import type { premierepro, Project, Sequence } from "@adobe/premierepro";

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const ppro = require("premierepro") as premierepro;

export async function getActiveProject(): Promise<Project | null> {
  return ppro.Project.getActiveProject();
}

export async function getActiveSequence(project: Project): Promise<Sequence | null> {
  return project.getActiveSequence();
}