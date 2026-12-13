"""IAM-only ingestion, inspection, and publication. Run from the repository root."""

import argparse
import json
import time
from pathlib import Path
from uuid import uuid4

import boto3
from botocore.exceptions import ClientError


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", required=True)
    parser.add_argument("--region", required=True)
    parser.add_argument("--stack", required=True)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("submit").add_argument("pdf", type=Path)
    commands.add_parser("status").add_argument("job_id")
    commands.add_parser("review").add_argument("job_id")
    publish = commands.add_parser("publish")
    publish.add_argument("job_id")
    publish.add_argument("--review-complete", action="store_true", required=True)
    args = parser.parse_args()
    aws = boto3.Session(profile_name=args.profile, region_name=args.region)
    stack = aws.client("cloudformation").describe_stacks(StackName=args.stack)[
        "Stacks"
    ][0]
    config = {item["OutputKey"]: item["OutputValue"] for item in stack["Outputs"]}
    db = aws.resource("dynamodb")
    jobs = db.Table(config["JobsName"])
    procedures = db.Table(config["ProceduresName"])
    s3 = aws.client("s3")
    if args.action == "submit":
        with args.pdf.open("rb") as handle:
            pdf = handle.read(10 * 1024 * 1024 + 1)
        if len(pdf) > 10 * 1024 * 1024 or not pdf.startswith(b"%PDF-"):
            parser.error("Se requiere un PDF de hasta 10 MB.")
        job_id = str(uuid4())
        key = f"sources/{job_id}.pdf"
        s3.put_object(
            Bucket=config["BucketName"],
            Key=key,
            Body=pdf,
            ContentType="application/pdf",
        )
        jobs.put_item(
            Item={
                "job_id": job_id,
                "source_key": key,
                "status": "PENDING",
                "created_at": int(time.time()),
                "expires_at": int(time.time()) + 604800,
            },
            ConditionExpression="attribute_not_exists(job_id)",
        )
        print("Trabajo:", job_id, flush=True)
        try:
            aws.client("sqs").send_message(
                QueueUrl=config["QueueUrl"], MessageBody=json.dumps({"job_id": job_id})
            )
        except ClientError:
            jobs.update_item(
                Key={"job_id": job_id},
                UpdateExpression="SET #status = :failed, safe_error = :error",
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":failed": "FAILED",
                    ":error": "No se pudo confirmar el envío a la cola.",
                    ":pending": "PENDING",
                },
                ConditionExpression="#status = :pending",
            )
            raise
        return
    job = jobs.get_item(Key={"job_id": args.job_id}, ConsistentRead=True).get("Item")
    if not job:
        parser.error("Trabajo inexistente.")
    if args.action == "status":
        print(json.dumps(job, default=str, ensure_ascii=False, indent=2))
        return
    if "upload_token_hash" in job:
        parser.error(
            "La convocatoria de un visitante solo está disponible para quien la cargó."
        )
    if job["status"] != "READY":
        parser.error("El procedimiento todavía no está disponible.")
    key = {"procedure_id": job["procedure_id"], "version": job["version"]}
    if args.action == "review":
        item = procedures.get_item(Key=key, ConsistentRead=True)["Item"]
        with s3.get_object(Bucket=config["BucketName"], Key=item["json_key"])[
            "Body"
        ] as body:
            print(body.read().decode("utf-8"))
        return
    procedures.update_item(
        Key=key,
        UpdateExpression="SET publication = :public, #status = :reviewed",
        ConditionExpression="#status IN (:ready, :reviewed)",
        ExpressionAttributeNames={"#status": "status"},
        ExpressionAttributeValues={
            ":public": "PUBLIC",
            ":ready": "READY",
            ":reviewed": "REVIEWED",
        },
    )
    print("Publicado:", job["procedure_id"], job["version"])


if __name__ == "__main__":
    main()
