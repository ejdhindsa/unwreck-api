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
    headline: 'Full Stack Software Developer',
    summary:
        'unwreck.dev is my project hub where I host and showcase all the projects that I have ever made',
    websiteUrl: 'https://ekamjot.me',
    githubUrl: 'https://github.com/ejdhindsa',
};
