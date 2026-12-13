import json
import os
import time
from contextlib import closing

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from app.compiler import digest
from app.domain import Procedure


class AwsStore:
    mode = "aws"

    def __init__(self):
        self.bucket = os.environ["S3_BUCKET"]
        dynamodb = boto3.resource("dynamodb")
        self.procedures = dynamodb.Table(os.environ["PROCEDURES_TABLE"])
        self.sessions = dynamodb.Table(os.environ["SESSIONS_TABLE"])
        self.voice = os.environ["POLLY_VOICE_ID"]
        self.voice_engine = os.getenv("POLLY_ENGINE", "neural")
        self.s3 = boto3.client("s3")
        self.polly = boto3.client("polly")

    def catalog(self, limit, cursor):
        options = {
            "IndexName": "catalog",
            "KeyConditionExpression": Key("publication").eq("PUBLIC"),
            "Limit": limit,
        }
        if cursor:
            procedure_id, separator, version = cursor.partition(":")
            if not separator or len(cursor) > 130:
                from app.main import fail

                fail(400, "INVALID_CURSOR", "El cursor no es válido.")
            options["ExclusiveStartKey"] = {
                "procedure_id": procedure_id,
                "version": version,
                "publication": "PUBLIC",
            }
        result = self.procedures.query(**options)
        last = result.get("LastEvaluatedKey")
        fields = (
            "procedure_id",
            "version",
            "title",
            "description",
            "institution",
            "status",
        )
        return [{key: item.get(key) for key in fields} for item in result["Items"]], (
            f"{last['procedure_id']}:{last['version']}" if last else None
        )

    def metadata(self, procedure_id, version):
        item = self.procedures.get_item(
            Key={"procedure_id": procedure_id, "version": version},
            ConsistentRead=True,
        ).get("Item")
        return item if item and item.get("publication") == "PUBLIC" else None

    def procedure(self, procedure_id, version):
        item = self.metadata(procedure_id, version)
        if not item:
            return None
        payload = self.s3.get_object(Bucket=self.bucket, Key=item["json_key"])
        with closing(payload["Body"]) as stream:
            return Procedure.model_validate_json(stream.read()), item["status"]

    def signed(self, key):
        return self.s3.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": key},
            ExpiresIn=300,
        )

    def source(self, procedure_id, version):
        return self.signed(self.metadata(procedure_id, version)["source_key"])

    def get(self, session_id):
        item = self.sessions.get_item(
            Key={"session_id": session_id}, ConsistentRead=True
        ).get("Item")
        return json.loads(item["body"]) if item else None

    def save(self, session_id, data, revision=None):
        key = {"session_id": session_id}
        if revision is None:
            self.sessions.put_item(
                Item={
                    **key,
                    "body": json.dumps(data),
                    "revision": 0,
                    "expires_at": data["expires_at"],
                },
                ConditionExpression="attribute_not_exists(session_id)",
            )
            return True
        try:
            self.sessions.update_item(
                Key=key,
                UpdateExpression="SET body = :body, revision = :next",
                ConditionExpression="revision = :previous AND expires_at > :now",
                ExpressionAttributeValues={
                    ":body": json.dumps(data),
                    ":next": data["revision"],
                    ":previous": revision,
                    ":now": int(time.time()),
                },
            )
        except ClientError as error:
            if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise
        return True

    def delete(self, session_id):
        self.sessions.delete_item(Key={"session_id": session_id})

    def audio(self, instruction, session_id):
        from app.main import fail

        voice_cache_id = (
            self.voice
            if self.voice_engine == "neural"
            else f"{self.voice_engine}-{self.voice}"
        )
        key = f"audio/{digest(instruction.encode())}/{voice_cache_id}.mp3"
        try:
            self.s3.head_object(Bucket=self.bucket, Key=key)
        except ClientError as error:
            if error.response["Error"]["Code"] not in {"404", "NoSuchKey"}:
                raise
            try:
                now = int(time.time())
                self.sessions.update_item(
                    Key={"session_id": session_id},
                    UpdateExpression="SET audio_after = :next",
                    ConditionExpression="expires_at > :now AND (attribute_not_exists(audio_after) OR audio_after <= :now)",
                    ExpressionAttributeValues={":now": now, ":next": now + 30},
                )
            except ClientError as limit:
                if limit.response["Error"]["Code"] == "ConditionalCheckFailedException":
                    fail(
                        429,
                        "AUDIO_LIMIT",
                        "Espera 30 segundos antes de generar otro audio.",
                    )
                raise
            reply = self.polly.synthesize_speech(
                Text=instruction,
                OutputFormat="mp3",
                VoiceId=self.voice,
                Engine=self.voice_engine,
            )
            with closing(reply["AudioStream"]) as stream:
                self.s3.put_object(
                    Bucket=self.bucket,
                    Key=key,
                    Body=stream.read(),
                    ContentType="audio/mpeg",
                )
        return self.signed(key)
