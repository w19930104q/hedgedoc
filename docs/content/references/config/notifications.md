# Notifications

Note change notifications are processed asynchronously. Saving a note only writes a
notification event in the same database transaction as the new revision; email and webhook
delivery happens in background jobs.

| Environment variable                          | Default     | Description                                                                 |
| --------------------------------------------- | ----------- | --------------------------------------------------------------------------- |
| `HD_NOTIFICATION_AGGREGATION_WINDOW_SECONDS`  | `300`       | Time window used to merge multiple changes of the same note into one notice. |
| `HD_NOTIFICATION_MAX_ATTEMPTS`                | `5`         | Maximum delivery attempts before a notification is marked failed.          |
| `HD_NOTIFICATION_RETRY_BASE_DELAY_SECONDS`    | `30`        | Base delay for exponential backoff between retries.                         |
| `HD_NOTIFICATION_REQUEST_TIMEOUT_MS`          | `5000`      | Timeout for outgoing webhook requests.                                      |
| `HD_SMTP_URL`                                 | *empty*     | Nodemailer SMTP connection URL. Email delivery is disabled while empty.     |
| `HD_NOTIFICATION_FROM_ADDRESS`                | *empty*     | Sender address used for email notifications.                                |

Notification payloads contain only note and subscription metadata, the modification time,
and modifier information. They never contain note content or revision content.
