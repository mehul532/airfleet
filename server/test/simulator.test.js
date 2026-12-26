import assert from "node:assert/strict";
import { test } from "node:test";
import Alert from "../models/Alert.js";
import Reading from "../models/Reading.js";
import Unit from "../models/Unit.js";
import { runSimulatorTick } from "../services/simulator.js";

const site = { _id: "school", profile: "wildfire_spike" };

function room(overrides = {}) {
  return {
    siteId: site,
    status: "active",
    powerState: false,
    aboveThresholdTicks: 0,
    belowThresholdTicks: 0,
    cumulativeParticulateLoad: 0,
    save: async () => {},
    ...overrides
  };
}

function useFleet(units) {
  Unit.find = (filter = {}) => ({
    populate: async () => units.filter((unit) => !filter.status || unit.status === filter.status)
  });
  Reading.create = async (reading) => reading;
  Alert.findOne = async () => null;
  Alert.create = async (alert) => alert;
}

test("rooms of one site share the air of the same tick", async () => {
  useFleet([room(), room(), room(), room()]);

  for (let tick = 0; tick < 300; tick += 1) {
    const readings = await runSimulatorTick();
    assert.equal(new Set(readings.map((reading) => reading.pm25)).size, 1);
  }
});

test("power flips on the third tick over the threshold, not before", async () => {
  const unit = room();
  useFleet([unit]);

  const states = [];
  for (const pm25 of [80, 80, 20, 80, 80, 80, 20, 20, 20]) {
    await runSimulatorTick({ pm25 });
    states.push(unit.powerState);
  }

  assert.deepEqual(states, [false, false, false, false, false, true, true, true, false]);
});

test("a unit whose filter is due keeps reporting and raises one alert", async () => {
  const alerts = [];
  const unit = room({ powerState: true, cumulativeParticulateLoad: 4995 });
  useFleet([unit]);
  Alert.create = async (alert) => alerts.push(alert);

  await runSimulatorTick({ pm25: 80 });
  assert.equal(unit.status, "needs_replacement");
  assert.equal((await runSimulatorTick({ pm25: 80 })).length, 1);
  assert.equal(alerts.length, 1);
});
