import { NO_ADS_ATTRIBUTE } from '@/lib/ads';

/** Put it on a page with too little of its own to carry ads: `AdSense` looks for it before it loads. */
export const NoAds = () => <span hidden {...{ [NO_ADS_ATTRIBUTE]: '' }} />;
