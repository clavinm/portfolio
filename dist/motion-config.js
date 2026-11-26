const portfolioMotion = Object.freeze({
  // Intro duration calibrated to starting.mov sequence (3.8s fluid narrative: single-line opening -> particle veil -> 2-line title).
  intro: Object.freeze({ fontGateMs: 400, enterMs: 1500, titleMs: 2300 }),
  pointer: Object.freeze({ followAt60Hz: .06, snap: .0005 }),
  strip: Object.freeze({ wheelRate: 6, dragRate: 19.5, glideRate: 4.7, wheelSettleMs: 150,
    previewVelocity: .2, previewOffset: .04, dragThresholdPx: 5, captionInMs: 800,
    wide: Object.freeze({ width: 51.3, height: 31.8, pitch: 54.9, focusWidth: 53, focusHeight: 33.5 }),
    narrow: Object.freeze({ width: 30, height: 18.6, pitch: 32.4, focusWidth: 31, focusHeight: 19.6 }) }),
  grid: Object.freeze({ followRate: 7, entryMs: 450, entryStaggerMs: 130, shade: .55 }),
  case: Object.freeze({ timelineSpeed: 1.2, panelMs: 1100, morphMs: 1300 }),
  about: Object.freeze({ sweepMs: 1400, counterMs: 2200 }),
  contact: Object.freeze({ revealMs: 1300, replyExampleMs: 2600 }),
  route: Object.freeze({ speed: 1.2, cutMs: 300, flyThroughMs: 1100 })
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
