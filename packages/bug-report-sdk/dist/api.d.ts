export interface WidgetConfig {
    /** Public project key — identifies the project, NOT a secret. */
    projectKey: string;
    /** QAlchemist backend base URL, e.g. https://api.qalchemist.app */
    apiBaseUrl?: string;
    /** Button label. Default "Report Bug". */
    buttonLabel?: string;
}
export interface WidgetHandle {
    destroy: () => void;
}
export interface ClientMetadata {
    page_url: string;
    timestamp: string;
    browser: string;
    viewport: string;
}
/** Collects ONLY the allowlisted metadata — nothing else is read or sent. */
export declare function collectMetadata(): ClientMetadata;
export declare function validateSubmission(description: string, screenshot: File | null): string | null;
export interface SubmitInput {
    title: string;
    description: string;
    screenshot: File | null;
}
/** Builds the multipart request body exactly as the backend expects. */
export declare function buildPayload(input: SubmitInput, metadata: ClientMetadata): FormData;
export declare function submitReport(config: Required<Pick<WidgetConfig, 'projectKey'>> & WidgetConfig, input: SubmitInput): Promise<void>;
