import { collectMetadata, validateSubmission, type WidgetConfig, type WidgetHandle } from './api';
/**
 * Creates the floating Report Bug widget inside a closed Shadow DOM so the host
 * app's CSS cannot leak in and widget styles cannot leak out.
 */
export declare function createQAlchemistWidget(config: WidgetConfig): WidgetHandle;
export { collectMetadata, validateSubmission };
