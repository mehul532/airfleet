import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../app.js";
import Reading from "../models/Reading.js";
import Site from "../models/Site.js";
import Unit from "../models/Unit.js";

test("changing the fan recalculates the baseline CADR", async () => {
  const stored = {
    _id: new mongoose.Types.ObjectId(),
    siteId: new mongoose.Types.ObjectId(),
    roomName: "Room 101",
    fanCFM: 420,
    numFilters: 4,
    roomVolumeM3: 180,
    baselineCADR: 8.32
  };
  // Stand-ins for the MongoDB driver, so the test needs no database.
  Unit.collection.findOne = async () => ({ ...stored });
  Unit.collection.findOneAndUpdate = async (_filter, update) => Object.assign(stored, update.$set);
  Unit.collection.updateOne = async (_filter, update) => {
    Object.assign(stored, update.$set);
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
  };
  Site.collection.find = () => ({ toArray: async () => [] });
  Reading.findOne = () => ({ sort: async () => null });

  const response = await request(createApp()).put(`/api/units/${stored._id}`).send({ fanCFM: 840 });

  assert.equal(response.status, 200);
  assert.equal(response.body.baselineCADR, 16.64);
});
