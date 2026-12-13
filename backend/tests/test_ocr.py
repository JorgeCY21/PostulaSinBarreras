from unittest.mock import Mock

from app.ocr import recover_scanned_pages


def test_recover_scanned_pages_keeps_original_page_numbers(monkeypatch):
    monkeypatch.setattr("app.ocr.time.sleep", lambda seconds: None)
    textract = Mock()
    textract.start_document_text_detection.return_value = {"JobId": "ocr-job"}
    textract.get_document_text_detection.side_effect = [
        {"JobStatus": "IN_PROGRESS"},
        {
            "JobStatus": "SUCCEEDED",
            "Blocks": [
                {"BlockType": "LINE", "Page": 1, "Text": "OCR of digital text"},
                {"BlockType": "LINE", "Page": 3, "Text": "Constancia de matrícula"},
            ],
            "NextToken": "more",
        },
        {
            "JobStatus": "SUCCEEDED",
            "Blocks": [
                {"BlockType": "WORD", "Page": 3, "Text": "vigente"},
                {"BlockType": "LINE", "Page": 3, "Text": "del periodo vigente."},
            ],
        },
    ]

    pages = recover_scanned_pages(
        textract, "bases", "private-sources/bases.pdf", "job-id", ["Bases", "", ""]
    )

    assert pages == ["Bases", "", "Constancia de matrícula\ndel periodo vigente."]
    textract.get_document_text_detection.assert_called_with(
        JobId="ocr-job", MaxResults=1000, NextToken="more"
    )
