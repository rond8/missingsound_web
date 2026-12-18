import {Composition} from 'remotion';
import {PromoVideo} from './PromoVideo';
import {ToolsVideo} from './ToolsVideo';
import {SoloVideo} from './SoloVideo';
import {SalmangkaPromo} from './SalmangkaPromo';
import {AwardsPromo, AWARDS_PROMO_DURATION} from './AwardsPromo';
import {FeaturePoster} from './FeaturePoster';
import {FeatureSlide} from './FeatureSlide';
import {PhoneShot} from './PhoneShot';

export const RemotionRoot = () => {
  return (
    <>
      <Composition
        id="PromoVideo"
        component={PromoVideo}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="ToolsVideo"
        component={ToolsVideo}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="SoloVideo"
        component={SoloVideo}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="SalmangkaPromo"
        component={SalmangkaPromo}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="AwardsPromo"
        component={AwardsPromo}
        durationInFrames={AWARDS_PROMO_DURATION}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="FeaturePoster"
        component={FeaturePoster}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1080}
      />
      <Composition
        id="FeatureSlide"
        component={FeatureSlide}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={{featureId: 'map'}}
      />
      <Composition
        id="PhoneShot"
        component={PhoneShot}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{screenId: 'map'}}
      />
    </>
  );
}
