import 'server-only';
import { METADATA_BASE } from '@/lib/constants';
import { parseDeploymentEnvironment } from './environment';

/** Read at request time so one image can serve production or any preview. */
export function getDeploymentEnvironment() {
  return parseDeploymentEnvironment(process.env);
}

/**
 * What relative metadata URLs (link preview images, canonicals) resolve
 * against: this deployment's own site, so staging and previews show their own
 * images. Prerendered pages read it at build time (see the Dockerfile).
 */
export function metadataBase(): URL {
  const deployment = getDeploymentEnvironment();
  return deployment.kind === 'production' ? METADATA_BASE : new URL(deployment.url);
}
