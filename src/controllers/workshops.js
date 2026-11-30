const mongoose = require('mongoose');
const Workshop = require('../models/Workshop');
const Booking = require('../models/Booking');
const validateId = require('../middleware/validate-id');
const { HttpError } = require('../middleware/errors');

const fields = ['title', 'description', 'startDate', 'capacity'];
const calendarDate = /^\d{4}-\d{2}-\d{2}$/;
const dateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

function isValidDate(value) {
  if (typeof value !== 'string' || !(calendarDate.test(value) || dateTime.test(value))) return false;
  const day = new Date(value.slice(0, 10));
  return Number.isFinite(Date.parse(value)) && Number.isFinite(day.getTime()) &&
    day.toISOString().slice(0, 10) === value.slice(0, 10) &&
    (!dateTime.test(value) || Number(value.slice(11, 13)) < 24);
}

function workshopFields(body = {}, partial = false) {
  const data = {};
  for (const field of fields) {
    if (partial && !Object.hasOwn(body, field)) continue;
    const value = body[field];
    let valid;
    switch (field) {
      case 'startDate':
        valid = isValidDate(value);
        break;
      case 'capacity':
        valid = Number.isSafeInteger(value) && value > 0;
        break;
      default:
        valid = typeof value === 'string' && Boolean(value.trim());
    }
    if (!valid) throw new HttpError(400, `Invalid or missing ${field}.`);
    data[field] = value;
  }
  if (Object.keys(data).length === 0) throw new HttpError(400, 'Provide a workshop field to update.');
  return data;
}

async function list(_request, response) {
  const workshops = await Workshop.find({ startDate: { $gt: new Date() } })
    .sort({ startDate: 1, _id: 1 });
  response.json({ workshops });
}

async function create(request, response) {
  const data = workshopFields(request.body);
  const workshop = await Workshop.create({ ...data, createdBy: request.userId });
  response.status(201).json({ workshop });
}

async function update(request, response) {
  const { id } = request.params;
  validateId(id);
  const data = workshopFields(request.body, true);
  const workshop = await mongoose.connection.transaction(async (session) => {
    const listing = await Workshop.lockForUpdate(id, session);
    if (!listing) throw new HttpError(404, 'Workshop not found.');
    if (data.capacity !== undefined) {
      const booked = await Booking.countDocuments({ workshop: id }).session(session);
      if (data.capacity < booked) throw new HttpError(409, 'Capacity is below the existing booking count.');
    }
    listing.set(data);
    return listing.save({ session });
  });
  response.json({ workshop });
}

module.exports = { list, create, update };
