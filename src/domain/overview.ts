export interface OperatorCard {
    name: string;
    headline: string;
    summary: string;
    websiteUrl: string;
    githubUrl: string;
}

// TODO: Temporary hardcoded operator card until the admin settings endpoint stores it in Postgres.
export const DEFAULT_OPERATOR_CARD: OperatorCard = {
    name: 'Ekamjot Singh',
    headline: 'Software & Systems Engineer',
    summary: 'A live index of my open-source projects, self-hosted tools, and infrastructure.',
    websiteUrl: 'https://ekamjot.me',
    githubUrl: 'https://github.com/ejdhindsa',
};
