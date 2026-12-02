CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE plans (
  code VARCHAR(20) PRIMARY KEY, display_name VARCHAR(50) NOT NULL, ai_model_key VARCHAR(100) NOT NULL,
  quota_limit INTEGER NOT NULL, quota_period VARCHAR(20) NOT NULL, price_amount BIGINT, currency VARCHAR(5), duration_days INTEGER, widget_enabled BOOLEAN NOT NULL DEFAULT false, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL, description TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, plan_code VARCHAR(20) NOT NULL REFERENCES plans(code),
  status VARCHAR(20) NOT NULL CHECK (status IN ('pending','active','expired','canceled')), started_at TIMESTAMPTZ, expires_at TIMESTAMPTZ, provider_subscription_ref VARCHAR(150), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id), subscription_id UUID REFERENCES subscriptions(id), provider_order_id VARCHAR(150) UNIQUE NOT NULL,
  provider_transaction_id VARCHAR(150), amount BIGINT NOT NULL, currency VARCHAR(5) NOT NULL, status VARCHAR(20) NOT NULL, checkout_url TEXT, paid_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), notification_fingerprint VARCHAR(128) UNIQUE NOT NULL, payment_transaction_id UUID NOT NULL REFERENCES payment_transactions(id), provider_order_id VARCHAR(150) NOT NULL, provider_transaction_id VARCHAR(150), transaction_status VARCHAR(30) NOT NULL, status_code VARCHAR(10) NOT NULL, fraud_status VARCHAR(30), signature_verified BOOLEAN NOT NULL, processing_status VARCHAR(20) NOT NULL, received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE widget_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), project_id UUID UNIQUE NOT NULL REFERENCES projects(id) ON DELETE CASCADE, public_key_hash VARCHAR(255) NOT NULL, key_prefix VARCHAR(20) NOT NULL, allowed_domains JSONB NOT NULL DEFAULT '[]', enabled BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE bug_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE, submitted_by UUID REFERENCES users(id), widget_integration_id UUID REFERENCES widget_integrations(id),
  source_type VARCHAR(20) NOT NULL CHECK (source_type IN ('dashboard','widget')), title VARCHAR(200) NOT NULL, description TEXT NOT NULL, expected_behavior TEXT, actual_behavior TEXT, environment_info JSONB, client_metadata JSONB,
  status VARCHAR(20) NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','In Progress','Resolved')), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE evidence_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), bug_report_id UUID NOT NULL REFERENCES bug_reports(id) ON DELETE CASCADE, file_name VARCHAR(255) NOT NULL, mime_type VARCHAR(100) NOT NULL, file_size BIGINT NOT NULL, storage_path VARCHAR(500) NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE ai_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), bug_report_id UUID NOT NULL REFERENCES bug_reports(id) ON DELETE CASCADE, status VARCHAR(20) NOT NULL, provider VARCHAR(100) NOT NULL, model_key VARCHAR(100) NOT NULL, idempotency_key VARCHAR(100) UNIQUE, result JSONB, error_message TEXT, started_at TIMESTAMPTZ NOT NULL DEFAULT now(), completed_at TIMESTAMPTZ
);
CREATE TABLE ai_usage_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), ai_analysis_id UUID UNIQUE NOT NULL REFERENCES ai_analyses(id), user_id UUID NOT NULL REFERENCES users(id), period_start TIMESTAMPTZ NOT NULL, model_key VARCHAR(100) NOT NULL, charged_units INTEGER NOT NULL DEFAULT 1, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO plans(code, display_name, ai_model_key, quota_limit, quota_period, widget_enabled) VALUES
 ('FREEMIUM','Freemium','freemium.default',10,'monthly',false), ('PREMIUM','Premium','premium.default',100,'monthly',true)
 ON CONFLICT (code) DO NOTHING;
