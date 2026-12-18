import {Config} from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
// Video-only assets (music) live outside public/ so they don't ship in the app bundle.
Config.setPublicDir('video-assets');
