import time

from botocore.exceptions import ClientError

from app.compiler import InvalidPDF


def recover_scanned_pages(client, bucket, key, job_id, native_pages):
    try:
        job = client.start_document_text_detection(
            DocumentLocation={"S3Object": {"Bucket": bucket, "Name": key}},
            ClientRequestToken=job_id,
        )
    except ClientError as error:
        if error.response["Error"]["Code"] in {
            "BadDocumentException",
            "UnsupportedDocumentException",
            "DocumentTooLargeException",
        }:
            raise InvalidPDF(
                "No pudimos leer el escaneo. Sube una copia más clara de las bases."
            ) from error
        raise

    params = {"JobId": job["JobId"], "MaxResults": 1000}
    deadline = time.monotonic() + 90
    result = client.get_document_text_detection(**params)
    while result["JobStatus"] == "IN_PROGRESS":
        if time.monotonic() >= deadline:
            raise RuntimeError("Textract sigue procesando el documento")
        time.sleep(3)
        result = client.get_document_text_detection(**params)

    lines = [[] for _ in native_pages]
    while True:
        if result["JobStatus"] != "SUCCEEDED":
            raise InvalidPDF(
                "No pudimos leer todo el escaneo. Sube una copia más clara de las bases."
            )
        for block in result["Blocks"]:
            page = block.get("Page", 0)
            if block["BlockType"] == "LINE" and 1 <= page <= len(lines):
                lines[page - 1].append(block["Text"])
        if not result.get("NextToken"):
            break
        result = client.get_document_text_detection(
            **params, NextToken=result["NextToken"]
        )

    pages = [
        native if native.strip() else "\n".join(scanned)
        for native, scanned in zip(native_pages, lines)
    ]
    if not any(page.strip() for page in pages):
        raise InvalidPDF(
            "El escaneo no contiene texto legible. Sube una copia más clara."
        )
    return pages
