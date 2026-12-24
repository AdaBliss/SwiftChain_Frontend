# Receipt OCR contract (proposed)

The frontend `receiptOcrService` expects the following endpoint. The backend
did not have a receipt OCR endpoint when this was written, so this is a proposal
that follows the existing `/api/v1/uploads/*` conventions (multipart upload,
cookie authentication, `{ success, message, data }` envelope). Until it exists,
the receipt preview shows an error and the user can still enter the fields by
hand.

## Request

`POST /api/v1/uploads/receipts/ocr`

- Content type: `multipart/form-data`
- Field `file`: receipt image, `image/jpeg` or `image/png`, at most 5 MB
- Authentication: existing session cookie (`withCredentials`)

## Response (200)

```json
{
  "success": true,
  "message": "Receipt processed.",
  "data": {
    "ocr": {
      "amount": 42.5,
      "date": "2026-12-01",
      "merchant": "Acme Stores"
    }
  }
}
```

- Every field of `ocr` may be `null` when the engine could not read it.
- `amount` is a non-negative number (a numeric string is also accepted).
- `date` is `YYYY-MM-DD` (an ISO timestamp is also accepted).
- `merchant` is a string.

## Errors

Standard envelope with a non-2xx status: `{ "success": false, "message": "..." }`.
`415` is used for unsupported file types and `413` for oversized files.

## Confirmation

OCR output is never submitted. After the user reviews and edits the fields, the
component calls `onVerify(receiptId, details)` with the confirmed
`{ amount, date, merchant }`. The consumer decides how to send them to the
existing receipt verification endpoint.
