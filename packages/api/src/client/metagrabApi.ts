import { render } from '@urbit/aura';
import { Atom } from '@urbit/nockjs';

import { createDevLogger } from '../lib/logger';
import * as domain from '../types';
import { getConstants } from '../types';
import * as ub from '../urbit';
import { base, rawRequest, rawRequestPath } from './requests';
import { getConfiguredShipUrl } from './urbit';

const logger = createDevLogger('metagrabApi', false);

// The ship's %fetch image endpoint for a remote image url. The ship fetches it
// server-side and returns the bytes only if they are a raster image, so hosts
// that send no CORS headers still work. Throws DeskUnsupportedError on desks
// before %groups 12.7.0.
export function getFetchImageUrl(url: string): string {
  const encodedUrl = render('uw', Atom.fromCord(url).number);
  const path = rawRequestPath(base.fetchImage)({ url: encodedUrl });
  return `${getConfiguredShipUrl() ?? ''}${path}`;
}

export async function getLinkMetadata(
  url: string
): Promise<domain.LinkMetadata | domain.LinkMetadataError> {
  try {
    const encodedUrl = render('uw', Atom.fromCord(url).number);
    logger.log('encoded', { url, encodedUrl });
    const response = await rawRequest(base.metagrab)<ub.LinkMetadataResponse>(
      { url: encodedUrl },
      { mode: 'cors' },
      10_000
    );
    logger.log('metagrab response', response);

    if (response.status !== 200) {
      logger.trackError(domain.AnalyticsEvent.ErrorFetchLinkMetadata, {
        message: `bad metagrab response: ${response.status}`,
        response,
      });
      return { type: 'error', reason: 'bad response' };
    }

    const parsed = parseLinkMetadataResponse(url, response);
    if (parsed.type === 'error') {
      logger.trackError(domain.AnalyticsEvent.ErrorFetchLinkMetadata, {
        message: `metagrab error: ${parsed.reason}`,
        response,
        parsedResponse: parsed,
      });
    } else {
      logger.trackEvent(domain.AnalyticsEvent.FetchLinkMetadata);
    }
    return parsed;
  } catch (error) {
    // The request rejects with the HTTP response for a non-2xx answer. The
    // ship answers 400 only for a malformed request or a target its address
    // guard refuses (private or local-only addresses), so report that as a
    // refusal and the caller won't hand the URL to the hosted fallback. (The
    // `status` inside a 200 body is the upstream site's, not the ship's.)
    if (isShipRefusal(error)) {
      logger.trackEvent(domain.AnalyticsEvent.FetchLinkMetadata, {
        refused: true,
      });
      return { type: 'error', reason: 'refused' };
    }
    logger.trackError(domain.AnalyticsEvent.ErrorFetchLinkMetadata, error);
    return { type: 'error', reason: 'unknown error' };
  }
}

function isShipRefusal(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    (error as { status: unknown }).status === 400
  );
}

function parseLinkMetadataResponse(
  url: string,
  response: ub.LinkMetadataResponse
): domain.LinkMetadata | domain.LinkMetadataError {
  const { result } = response;
  if (!result) {
    return { type: 'redirect' };
  }

  if (typeof result === 'string') {
    logger.error(`link preview error: ${result}`);
    return { type: 'error', reason: result };
  }

  if (result.type === 'page') {
    const { site_icon, site_name, title, image, description } = result;

    const siteIconUrl = site_icon?.[0]?.value;
    const siteName = site_name?.[0]?.value;
    const siteTitle = title?.[0]?.value;
    const siteDescription = description?.[0]?.value;
    const imageData = parseImageData(url, image ?? []);

    const parsed: domain.LinkMetadata = {
      type: 'page',
      url,
      siteIconUrl,
      siteName,
      title: siteTitle,
      description: siteDescription,
      previewImageUrl: imageData.url,
      previewImageHeight: imageData.height,
      previewImageWidth: imageData.width,
    };
    logger.log(`parsed page metadata`, parsed);
    return parsed;
  }

  if (result.type === 'file') {
    const parsed: domain.LinkMetadata = {
      type: 'file',
      url,
      mime: result.mime,
      isImage: result.mime.startsWith('image/'),
    };
    return parsed;
  }

  return { type: 'error', reason: 'unknown' };
}

function grabImageUrl(url: string, data: ub.LinkMetadataItem[]) {
  return data.find((item) => {
    if (item.attributes?.secure_url) {
      return true;
    }

    if (!('attributes' in item)) {
      return true;
    }

    return !url.startsWith(item.value);
  })?.value;
}

function parseImageData(url: string, data: ub.LinkMetadataItem[]) {
  const twitter = grabImageUrl(
    url,
    data.filter((item) => item.namespace === 'twitter' && item.key === 'image')
  );
  const og = data.filter(
    (item) => item.namespace === 'og' && item.key === 'image'
  );

  // API returns the URL as the value if there isn't a value for a
  // particular set of tags aka "attributes" like image height/width
  const ogImage = grabImageUrl(url, og);
  const ogHeight = og.find((item) => item.attributes?.height)?.attributes
    ?.height;
  const ogWidth = og.find((item) => item.attributes?.width)?.attributes?.width;

  return {
    url: ogImage || twitter || data[0]?.value,
    height: ogHeight,
    width: ogWidth,
  };
}

export async function getFallbackLinkMetadata(
  url: string
): Promise<domain.LinkMetadata | domain.LinkMetadataError> {
  try {
    const env = getConstants();
    const response = await fetch(`${env.INVITE_SERVICE_ENDPOINT}/linkPreview`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url }),
    });
    if (!response.ok) {
      throw new Error(`fallback link meta bad response: ${response.status}`);
    }
    const payload = await response.json();
    if (!payload || typeof payload !== 'object') {
      throw new Error('fallback link meta payload invalid');
    }

    const meta: domain.LinkMetadata = {
      type: 'page',
      url,
      siteIconUrl: payload.siteIconUrl || '',
      siteName: payload.siteName || '',
      title: payload.title || '',
      description: payload.description || '',
      previewImageUrl: payload.previewImageUrl || '',
    };
    return meta;
  } catch (e) {
    console.log('fallback no good', e);
    logger.trackError('Failed to get fallback link metadata response', e);
    return { type: 'error', reason: 'unknown error' };
  }
}
