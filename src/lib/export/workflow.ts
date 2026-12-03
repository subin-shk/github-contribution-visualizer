import { configToParams, type WorldConfig } from '../config/schema.ts';

export interface WorkflowInput {
  /** owner/repo hosting GitHub Contribution Visualizer (the composite action). */
  actionRepo: string;
  login: string;
  config: WorldConfig;
  output?: string;
}

/** Major-version tag generated workflows pin, so fixes arrive without breaking changes. */
export const ACTION_VERSION = 'v1';

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const OUTPUT = /^[A-Za-z0-9_./-]+\.svg$/;

/**
 * How often the scheduled workflow should run. Automatic themes flip on the hour, so they need an
 * hourly run; fixed themes only need to pick up new contributions a few times a day.
 */
export function workflowCron(config: WorldConfig): string {
  return config.theme === 'auto' ? '0 * * * *' : '17 */6 * * *';
}

/** YAML-quote a scalar with single quotes. */
const q = (value: string) => `'${value.replace(/'/g, "''")}'`;

/** A workflow for the user's profile repository that regenerates the SVG and commits it. */
export function buildWorkflowYaml({ actionRepo, login, config, output = 'contribution-world.svg' }: WorkflowInput): string {
  const repo = REPO.test(actionRepo) ? actionRepo : 'OWNER/contribution-world';
  const file = OUTPUT.test(output) && !output.includes('..') ? output : 'contribution-world.svg';
  const options = configToParams(config).toString();
  return `name: GitHub Contribution Visualizer

on:
  schedule:
    - cron: ${q(workflowCron(config))}
  workflow_dispatch:

permissions:
  contents: write

jobs:
  render:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Render contribution graph
        uses: ${repo}@${ACTION_VERSION}
        with:
          username: ${q(login)}
          options: ${q(options)}
          output: ${q(file)}

      - name: Commit image
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add ${q(file)}
          git diff --staged --quiet || (git commit -m "Update contribution graph" && git push)
`;
}
