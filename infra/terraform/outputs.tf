output "table_name" {
  value = aws_dynamodb_table.tasks.name
}

output "bucket_name" {
  value = aws_s3_bucket.attachments.bucket
}
