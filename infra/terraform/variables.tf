variable "region" {
  type    = string
  default = "us-east-1"
}

variable "aws_endpoint" {
  description = "Floci endpoint"
  type        = string
  default     = "http://localhost:4566"
}

variable "environment" {
  type    = string
  default = "dev"
}
