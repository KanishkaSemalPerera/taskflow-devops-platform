locals {
  tags = {
    Project     = "taskflow"
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

resource "aws_dynamodb_table" "tasks" {
  name         = "taskflow-tasks"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }

  tags = local.tags
}

resource "aws_s3_bucket" "attachments" {
  bucket        = "taskflow-attachments"
  force_destroy = true
  tags          = local.tags
}
