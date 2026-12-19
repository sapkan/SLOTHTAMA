(() => {
  const config = Object.freeze({
    TIME_SCALE: 120, BODY_LENGTH: 105, STEP_SECONDS: 3.8, TREE_BLPS: .028, GROUND_BLPS: .016,
    MAX_GROUND_BLPS: .025, MAX_TREE_BLPS: .042, SETTLE_SECONDS: .8,
    REVERSE_SECONDS: 15.2, PIVOT_SECONDS: 8, MAX_CARRY_SPEED: 1350,
    MAX_ACCELERATION: 6500, MAX_SPIN: 3.1, MAX_ANGULAR_ACCEL: 10,
    MAX_HEAD_RATE: .34, MAX_HEAD_TILT: Math.PI / 6,
    PATROL_RECT: 'workArea', URGENT_MULT: 1.3, CORNER_SECONDS: 2.4,
    WINDOW_STABLE_MS: 1500, SWITCH_STABLE_MS: 3000, RECT_SMOOTH_MS: 100,
    ALERT_MS: 500, LAND_PAUSE_MS: 1000, BODY_THICKNESS: 64,
    DEFAULT_CLIP_POSES: Object.freeze({
      walk: { rendered_back: [0, -1], rendered_forward: [1, 0], contact: [0.5, 1] },
      hang: { rendered_back: [0, 1], rendered_forward: [1, 0], contact: [0.5, 0] },
      wall: { rendered_back: [-1, 0], rendered_forward: [0, -1], contact: [1, 0.5] },
    }),
    FRAME_MS: 1000 / 30, PHYSICS_STEP: 1 / 120,
    FLOOR_CROSS_SECONDS: 165, WALL_CROSS_SECONDS: 195, CEILING_CROSS_SECONDS: 220,
    STEP_DISTANCE: 22, CLIP_DRAW_SIZE: 128, CLIP_REFERENCE_WIDTH: 1920,
    GRAB_DISTANCE: 80, TURN_SECONDS: .65, SLEEP_MS: 11000,
    MAX_REGIONS: 128, SAVE_TICK_MS: 30000, OFFLINE_CAP_MS: 8 * 3600000,
    START_ENERGY: 80, START_HUNGER: 20, START_AFFECTION: 30, START_COINS: 60,
    ENERGY_PER_HOUR: 3, HUNGER_PER_HOUR: 1.5, GRAZE_AT: 55, COINS_PER_HOUR: 10,
    PET_AFFECTION: 5, FEED_HUNGER: 25, FEED_COST: 5,
  });
  if (typeof module === 'object') module.exports = config;
  else globalThis.SlothConfig = config;
})();
