import type { RequestHandler } from 'express';
import { z } from 'zod';
import { query } from '../../database/db.js';
import { AppError } from '../../middleware/errors.js';
import { getGitHubClient, normalizeRepositoryInput } from '../../integrations/github/github.client.js';

interface ProjectRow {
  id: string;
  github_repository: string | null;
  github_default_branch: string | null;
}

const linkSchema = z.object({
  repository: z.string().trim().min(1).max(300),
});

const branchQuerySchema = z.object({
  branch: z.string().trim().min(1).max(150).optional(),
});

async function ownedProject(projectId: string, userId: string): Promise<ProjectRow> {
  const result = await query<ProjectRow>(
    'SELECT id, github_repository, github_default_branch FROM projects WHERE id = $1 AND owner_user_id = $2',
    [projectId, userId],
  );
  if (!result.rows[0]) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');
  return result.rows[0];
}

function emptyGitHubPayload() {
  return { repository: null, branches: [], commits: [], selectedBranch: null };
}

export const getProjectGitHub: RequestHandler = async (req, res, next) => {
  try {
    const project = await ownedProject(String(req.params.projectId), req.user!.id);
    if (!project.github_repository) {
      res.json(emptyGitHubPayload());
      return;
    }
    const filters = branchQuerySchema.parse(req.query);
    const client = getGitHubClient();
    const repository = await client.getRepository(project.github_repository);
    const branch = filters.branch ?? project.github_default_branch ?? repository.defaultBranch;
    const [branches, commits] = await Promise.all([
      client.listBranches(project.github_repository),
      client.listCommits(project.github_repository, branch),
    ]);
    res.json({ repository, branches, commits, selectedBranch: branch });
  } catch (error) {
    next(error);
  }
};

export const linkProjectGitHub: RequestHandler = async (req, res, next) => {
  try {
    const project = await ownedProject(String(req.params.projectId), req.user!.id);
    const body = linkSchema.parse(req.body);
    const fullName = normalizeRepositoryInput(body.repository);
    const client = getGitHubClient();
    // Verify the repository is readable before saving the project setting.
    const repository = await client.getRepository(fullName);
    await query(
      'UPDATE projects SET github_repository = $1, github_default_branch = $2 WHERE id = $3 AND owner_user_id = $4',
      [fullName, repository.defaultBranch, project.id, req.user!.id],
    );
    const [branches, commits] = await Promise.all([
      client.listBranches(fullName),
      client.listCommits(fullName, repository.defaultBranch),
    ]);
    res.json({ repository, branches, commits, selectedBranch: repository.defaultBranch });
  } catch (error) {
    next(error);
  }
};

export const unlinkProjectGitHub: RequestHandler = async (req, res, next) => {
  try {
    const project = await ownedProject(String(req.params.projectId), req.user!.id);
    await query(
      'UPDATE projects SET github_repository = NULL, github_default_branch = NULL WHERE id = $1 AND owner_user_id = $2',
      [project.id, req.user!.id],
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
