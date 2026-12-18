-- Projects can point at a GitHub repository so the dashboard can read branches
-- and commit history. Repository identifiers are stored as "owner/repo" only;
-- no credentials or tokens are persisted.
ALTER TABLE projects
  ADD COLUMN github_repository VARCHAR(200),
  ADD COLUMN github_default_branch VARCHAR(150);
