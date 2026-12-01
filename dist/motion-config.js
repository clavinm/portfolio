// Eye landmarks measured in the held frame of the cleaned sitting clip.
const seatedEyes = Object.freeze({
  center: [1016.053, 318.338], span: 134.695, roll: -3.422
});

const portfolioMotion = Object.freeze({
  intro: Object.freeze({
    // Local frame 0 is starting.mov CFR f120. See notes/intro-spec.md.
    fps: 60,
    endFrame: 257,
    assetWaitMs: 800, // Local startup budget, outside the measured timeline.
    tracks: Object.freeze({
      firstName: [29, 52],
      lastName: [34, 52], // Shared readable-name anchor. Separate settle frame is NOT FOUND.
      nameExit: [167, 192], // f286 is the last intact CFR sample (local f166).
      portrait: [45, 147],
      color: [177, 220],
      roleFirst: [169, 196],
      roleWeb: [187, 215],
      roleLast: [195, 226],
      roleJoin: [198, 217],
      brand: [197, 213],
      portfolio: [217, 224],
      about: [221, 230],
      contact: [225, 235],
      cue: [238, 244],
      arrow: [231, 257] // Visible by f351 and complete by f377.
    }),
    room: Object.freeze({ startMs: 3321, durationMs: 656, ease: [.5683, 0, .5171, .8402] }),
    arrowEase: [.25, 1, .5, 1], // Saved code's cue stroke curve, retimed to the visible window.
    // Local art direction for the Clavin portrait and typography.
    inkLiftEm: .17,
    inkScale: .97,
    whiteField: 33,
    grayExposure: .31,
    // Live scenes/hero/preset.json, particles, depth, look and intro.
    sculpture: Object.freeze({ count: 408000, countMobile: 120000, size: .5,
      sizeRandom: .4, density: 1.5, depthDensity: 1.4, depthScale: .16,
      depthCurve: 1.01, brightness: 3.15, assemble: 1.6, flight: 1.6,
      settledInk: .55 // Local grayscale calibration, starting.mov CFR 266 and 294.
    })
  }),
  body: Object.freeze({
    // Review-space point and eye measurements. See notes/body-build-verification.md.
    fps: 60,
    reviewWidth: 1470,
    reviewHeight: 776,
    homeOrigin: [1149.841, 283.117],
    aboutEyes: seatedEyes,
    eyeSpanRatio: Math.hypot(34, 3) / seatedEyes.span,
    eyeRollDelta: Math.atan2(-3, 34) * 180 / Math.PI - seatedEyes.roll,
    // Live Home updateCamera interpolates camera.limit to photo.limit after development.
    home: Object.freeze({ limit: 8, fov: 10, followAt60Hz: .11, relief: .16 }),
    // onclick-page-transitions.mov CFR60 f132–348. The film contains this
    // forward run and the same compressed frames in reverse after f216.
    homeShot: Object.freeze({ end: 348-132, push: 192-132, close: 288-132,
      panel: 312-132, panelEnd: 348-132,
      // Horizontal eye midpoint in the delivered 1920px film, as a percentage.
      // Frame zero also shares the Home still's 60% narrow-screen alignment.
      eyeCenter: [[0,60],[24,59.03],[48,58.6],[60,58.94],[72,58.53],[84,58.61],[96,57.79],
        [120,54.39],[144,52.5],[156,51.97],[180,50.8],[204,50.05],[216,50]] }),
    aboutFilm: Object.freeze({
      // CFR60 test.mov: work exit f2568–2584, paper starts f2696.
      playbackRate: 1,
      galleryExitMs: (2584 - 2568) * 1000 / 60,
      panelCueSec: (2696 - 2584) / 60,
      copyDelaySec: 1 / 1.2, // About sequence, bundle 5049:30616.
      copyFadeSec: .8 / 1.2,
      copyStaggerSec: .04 / 1.2,
      stallMs: 1800,
      cutMs: 300
    }),
    aboutSweepDistance: .8,
    aboutSweepMs: 634,
    aboutSweepStartFrame: 112,
    recede: [
      [0, 0.0, 0.0, 0.0, 1.0],
      [4, -0.1386, 0.343, -0.0332, 0.99745],
      [8, -0.2721, 1.5421, 0.0292, 0.99142],
      [12, -0.5486, 3.6234, 0.0252, 0.97879],
      [16, -0.9801, 6.7157, 0.0771, 0.96229],
      [20, -1.8052, 11.5503, -0.0186, 0.93367],
      [24, -2.5306, 16.7199, 0.0632, 0.90411],
      [28, -2.8576, 20.8471, 0.3184, 0.87973],
    ],
    aboutPush: [
      [0, 0.0, 0.0, 0.0, 1.0],
      [12, -15.5, -10.0, -2.7263, 1.61722],
      [24, -15.0, -20.0, 2.0299, 2.49211],
      [36, -22.0, -28.5, 3.9944, 3.83782],
      [48, -17.5, -28.0, 2.6589, 5.30079],
      [60, -15.5, 1.0, 2.1388, 6.65659],
      [72, -21.5, 26.5, 1.3764, 6.87714],
      [84, -22.5, 26.0, 1.6714, 6.8743],
      [96, -31.0, 25.5, 1.4956, 7.05411],
    ],
    aboutSettle: [
      [0, 0.0, 0.0, 0.0, 1.0],
      [24, -86.5, 14.0, 0.3835, 0.95405],
      [48, -113.0, 22.5, -0.4399, 0.97033],
      [104, -111.0, 20.5, -0.2874, 1.00042],
    ],
    contactCrop: [
      [0, 0.0, 0.0, 0.0, 1.0],
      [8, 0.5, -1.0, 0.5441, 0.99415],
      [16, 8.5, -5.5, 0.4571, 1.03425],
      [24, 26.0, -19.5, 1.6127, 1.04761],
      [32, 77.0, -48.5, 2.093, 1.02712],
      [40, 114.0, -73.5, 2.1871, 1.05694],
      [48, 145.0, -85.5, 2.1871, 1.05694],
      [56, 153.5, -94.5, 1.7012, 1.07245],
    ]
  }),
  scroll: Object.freeze({
    aboutFollow: .10, contactFollow: .12, snapPx: .3,
    glideRate: 7, dragRate: 30, springSnapPx: .05, snapSpeed: 1,
    aboutSnapSpeed: 5, overscroll: .35, fling: .3, flingIdleMs: 80, panelLinePx: 100 / 6
  }),
  pointer: Object.freeze({ followAt60Hz: .06, snap: .0005 }),
  strip: Object.freeze({ wheelRate: 6, dragRate: 19.5, glideRate: 4.7,
    pull: Object.freeze({max: .335, speed: 3.35, follow: .19, release: .04, frameSpread: 3}), wheelSettleMs: 150,
    previewVelocity: .2, previewOffset: .04, dragThresholdPx: 5, captionInMs: 800, captionOutMs: 300, wheelThreshold: 60, slow: 1,
    wide: Object.freeze({ width: 51.3, height: 31.8, pitch: 54.9, focusWidth: 53, focusHeight: 33.5 }),
    narrow: Object.freeze({ width: 30, height: 18.6, pitch: 32.4, focusWidth: 31, focusHeight: 19.6 }) }),
  grid: Object.freeze({ followRate: 7, entryMs: 450, entryStaggerMs: 130, shade: .55 }),
  case: Object.freeze({ timelineSpeed: 1.2, panelMs: 1100, morphMs: 1300 }),
  about: Object.freeze({ sweepMs: 1400, counterMs: 2200 }),
  contact: Object.freeze({ revealMs: 1300, replyExampleMs: 2600 }),
  // Saved main-Cm-r6kin.js:5049, mm, F, he and R.
  route: Object.freeze({ speed: 1.2, cutMs: 300, flyThroughMs: 1100,
    filmRate: 1.3, pullBack: .8, overlap: .08, eyeExitLeadMs: 80 })
});

function dampedStep(position, velocity, goal, rate, seconds) {
  const offset = position - goal;
  const drift = velocity + rate * offset;
  const decay = Math.exp(-rate * seconds);
  return {
    position: goal + (offset + drift * seconds) * decay,
    velocity: (velocity - rate * drift * seconds) * decay
  };
}

function motionFollow(fraction, seconds) {
  return 1 - (1 - fraction) ** (60 * seconds);
}

function motionBezier(value, [x1, y1, x2, y2]) {
  if (value <= 0 || value >= 1) return value;
  const component = (t, p1, p2) => 3 * t * (1 - t) * ((1 - t) * p1 + t * p2) + t ** 3;
  let low = 0;
  let high = 1;
  for (let iteration = 0; iteration < 18; iteration += 1) {
    const t = (low + high) / 2;
    if (component(t, x1, x2) < value) low = t;
    else high = t;
  }
  return component((low + high) / 2, y1, y2);
}
