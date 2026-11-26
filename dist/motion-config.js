const portfolioMotion = Object.freeze({
  // Phase 1 bundle inventory and Phase 2 recording fits.
  intro: Object.freeze({ fontGateMs: 800, enterMs: 1400, titleMs: 1700 }),
  pointer: Object.freeze({ followAt60Hz: .06, snap: .0005 }),
  strip: Object.freeze({ wheelRate: 6, dragRate: 19.5, glideRate: 4.7, wheelSettleMs: 150,
    previewVelocity: .2, previewOffset: .04, dragThresholdPx: 5, captionInMs: 800 }),
  grid: Object.freeze({ followRate: 7, entryStaggerMs: 130, shade: .55 }),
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
