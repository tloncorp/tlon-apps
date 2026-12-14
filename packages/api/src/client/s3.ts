// Keep the custom storage SDK out of startup and hosted uploads.
export { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
export { getSignedUrl } from '@aws-sdk/s3-request-presigner';
