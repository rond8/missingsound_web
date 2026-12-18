import { AdMob, BannerAdPosition, BannerAdSize, RewardAdPluginEvents } from '@capacitor-community/admob';
import { Capacitor } from '@capacitor/core';

export const ADS = {
  banner: 'ca-app-pub-3066204861051598/7895086246',
  interstitial: 'ca-app-pub-3066204861051598/6582004576',
  rewarded: 'ca-app-pub-3066204861051598/9026641415'
};

// The AdMob web fallback logs every call to the console and shows nothing.
// All helpers below are silent no-ops on web — ads only run in the native shell.
const isNative = () => Capacitor.isNativePlatform();

function setAdHeight(px) {
  try {
    document.documentElement.style.setProperty('--ad-height', px);
  } catch (e) { /* noop */ }
}

export async function initializeAdMob() {
  if (!isNative()) return;
  await AdMob.initialize({
    requestTrackingAuthorization: true,
    // testingDevices: ['YOUR_DEVICE_ID'],
    // initializeForTesting: true,
  });
}

export async function showBanner() {
  if (!isNative()) {
    setAdHeight('0px');
    return;
  }
  const options = {
    adId: ADS.banner,
    adSize: BannerAdSize.ADAPTIVE_BANNER,
    position: BannerAdPosition.BOTTOM_CENTER,
    margin: 0,
    isTesting: false,
  };
  await AdMob.showBanner(options);
  // Set custom CSS variable to push UI up
  setAdHeight('60px');
}

export async function hideBanner() {
  if (!isNative()) {
    setAdHeight('0px');
    return;
  }
  await AdMob.hideBanner();
  setAdHeight('0px');
}

export async function resumeBanner() {
  if (!isNative()) return;
  await AdMob.resumeBanner();
}

export async function removeBanner() {
  if (!isNative()) return;
  await AdMob.removeBanner();
}

export async function prepareInterstitial() {
  if (!isNative()) return;
  await AdMob.prepareInterstitial({
    adId: ADS.interstitial,
    isTesting: false,
  });
}

export async function showInterstitial() {
  if (!isNative()) return;
  await AdMob.showInterstitial();
}

export async function prepareRewarded() {
  if (!isNative()) return;
  await AdMob.prepareRewardVideoAd({
    adId: ADS.rewarded,
    isTesting: false,
  });
}

export async function showRewarded() {
  if (!isNative()) return null;
  return await AdMob.showRewardVideoAd();
}

/**
 * Shows a rewarded ad and runs `onRewarded` ONLY after the AdMob
 * RewardAdPluginEvents.Rewarded event fires. The caller can therefore keep
 * the Supabase `boost_artist_with_ad` RPC inside that event handler.
 *
 * Resolves with whatever `onRewarded` returns, or rejects when the user
 * closes the ad early / the ad fails to load or show.
 * On web it resolves `null` (no ad, no reward).
 */
export async function showRewardedForBoost(onRewarded) {
  if (!isNative()) return null;

  return new Promise((resolve, reject) => {
    let settled = false;
    let rewardResult = null;
    let rewardError = null;
    let rewardPromise = null;
    const handles = [];

    const cleanup = async () => {
      for (const handle of handles) {
        try { await handle.remove(); } catch (e) { /* listener already gone */ }
      }
    };

    const finish = async (value, error) => {
      if (settled) return;
      settled = true;
      await cleanup();
      if (error) reject(error);
      else resolve(value);
    };

    const waitForReward = async () => {
      // The Rewarded event can arrive a beat before Dismissed; wait briefly
      // so we never close the flow before the RPC has even started.
      if (!rewardPromise) {
        await new Promise((done) => setTimeout(done, 500));
      }
      if (rewardPromise) await rewardPromise;
    };

    (async () => {
      try {
        handles.push(await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
          if (settled || rewardPromise) return;
          rewardPromise = (async () => {
            try {
              rewardResult = await onRewarded();
            } catch (err) {
              rewardError = err;
            }
          })();
        }));

        handles.push(await AdMob.addListener(RewardAdPluginEvents.Dismissed, async () => {
          // Wait for the Supabase RPC started inside the Rewarded event.
          await waitForReward();
          if (rewardError) return finish(null, rewardError);
          if (rewardResult) return finish(rewardResult);
          return finish(null, new Error('Watch the full ad to earn Support Points.'));
        }));

        handles.push(await AdMob.addListener(RewardAdPluginEvents.FailedToShow, async (err) => {
          await waitForReward();
          if (rewardResult) return finish(rewardResult);
          return finish(null, new Error(err?.message || 'The ad could not be shown.'));
        }));

        handles.push(await AdMob.addListener(RewardAdPluginEvents.FailedToLoad, (err) => {
          return finish(null, new Error(err?.message || 'The ad could not be loaded.'));
        }));

        await prepareRewarded();
        await AdMob.showRewardVideoAd();
      } catch (err) {
        return finish(null, err);
      }
    })();
  });
}
