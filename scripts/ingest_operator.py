"""IAM-only ingestion, inspection, and publication. Run from the repository root."""

import argparse
import json
import re
import sys
import time
from pathlib import Path
from uuid import uuid4

import boto3
from botocore.exceptions import ClientError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.compiler import (
    MAX_BYTES,
    compile_procedure,
    extract_document_links,
    extract_pages,
)
from app.ocr import recover_scanned_pages


def publish_revision(args, aws, procedures, s3, bucket, original):
    match = re.fullmatch(r"v([1-9][0-9]{0,8})", args.version)
    previous = re.fullmatch(r"v([1-9][0-9]{0,8})", original["version"])
    if not match or not previous or int(match[1]) <= int(previous[1]):
        raise ValueError("Usa una versión numérica superior, por ejemplo v2.")

    key = {"procedure_id": original["procedure_id"], "version": args.version}
    if procedures.get_item(Key=key, ConsistentRead=True).get("Item"):
        raise ValueError("Esa versión ya existe. Elige una versión nueva.")

    revision_id = str(uuid4())
    source_key = original["source_key"]
    if args.pdf:
        with args.pdf.open("rb") as source:
            data = source.read(MAX_BYTES + 1)
        pages = extract_pages(data)
    else:
        with s3.get_object(Bucket=bucket, Key=source_key)["Body"] as source:
            data = source.read(MAX_BYTES + 1)
        pages = extract_pages(
            data,
            recover_pages=lambda native: recover_scanned_pages(
                aws.client("textract"), bucket, source_key, revision_id, native
            ),
        )
    raw = json.loads(args.procedure.read_text(encoding="utf-8-sig"))
    if isinstance(raw, dict):
        raw.pop("document_links", None)
    if isinstance(raw, dict) and isinstance(raw.get("requirements"), list):
        for requirement in raw["requirements"]:
            if (
                isinstance(requirement, dict)
                and requirement.get("verification_status") == "TEXT_MATCHED"
            ):
                requirement["verification_status"] = "UNREVIEWED"
    reviewed = compile_procedure(pages, json.dumps(raw, ensure_ascii=False))
    reviewed.document_links = extract_document_links(data, pages)
    if not any(
        item.verification_status == "TEXT_MATCHED" for item in reviewed.requirements
    ):
        raise ValueError(
            "La revisión debe tener al menos un requisito con cita contrastada."
        )
    if len(reviewed.dates) != len(raw["dates"]):
        raise ValueError("Corrige las citas de las fechas antes de publicar.")

    if args.pdf:
        source_key = f"sources/{revision_id}.pdf"
        s3.put_object(
            Bucket=bucket, Key=source_key, Body=data, ContentType="application/pdf"
        )
    json_key = f"procedures/{key['procedure_id']}/{key['version']}/{revision_id}.json"
    s3.put_object(
        Bucket=bucket,
        Key=json_key,
        Body=reviewed.model_dump_json(exclude_unset=True).encode(),
        ContentType="application/json",
    )
    procedures.put_item(
        Item={
            **key,
            "status": "REVIEWED",
            "publication": "PUBLIC",
            "source_key": source_key,
            "json_key": json_key,
            "title": reviewed.title,
            "institution": reviewed.institution,
            "description": reviewed.description,
            "created_at": int(time.time()),
            "schema_version": reviewed.schema_version,
        },
        ConditionExpression="attribute_not_exists(procedure_id)",
    )
    print("Publicado:", key["procedure_id"], key["version"])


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
    revise = commands.add_parser("revise")
    revise.add_argument("job_id")
    revise.add_argument("version")
    revise.add_argument("procedure", type=Path)
    revise.add_argument("--pdf", type=Path)
    revise.add_argument("--review-complete", action="store_true", required=True)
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
    if args.action == "revise":
        original = procedures.get_item(Key=key, ConsistentRead=True).get("Item")
        if not original:
            parser.error("No se encontró el procedimiento de origen.")
        try:
            publish_revision(args, aws, procedures, s3, config["BucketName"], original)
        except ValueError as error:
            parser.error(str(error))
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
