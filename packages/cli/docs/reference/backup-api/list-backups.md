# List backups

List available backups in descending creation order.

```http
GET /backups
```

## Parameters

| Name | In | Type | Required | Description |
| --- | --- | --- | --- | --- |
| `limit` | query | `integer` | No | Maximum number of backups to return. |

## Responses

| Status | Description | Body |
| --- | --- | --- |
| `200` | Available backups. | `Backup[]` · `application/json` |

`Backup`:

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `string` | Yes | Stable identifier of the backup. |
| `createdAt` | `string` | Yes | When the backup completed. |

Example `200`:

```json
[
  {
    "id": "backup-2026-12-03",
    "createdAt": "2026-12-03T00:00:00Z"
  }
]
```
