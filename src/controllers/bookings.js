const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const { HttpError } = require('../middleware/errors');
const Workshop = require('../models/Workshop');
const validateId = require('../middleware/validate-id');

async function create(request, response) {
  const { id } = request.params;
  validateId(id);
  const filter = { workshop: id, member: request.userId };
  const duplicate = new HttpError(409, 'You already booked this workshop.');

  try {
    const booking = await mongoose.connection.transaction(async (session) => {
      const workshop = await Workshop.lockForUpdate(id, session);
      if (!workshop) throw new HttpError(404, 'Workshop not found.');
      if (workshop.startDate <= new Date()) throw new HttpError(409, 'Workshop has already started.');
      if (await Booking.exists(filter).session(session)) throw duplicate;
      const booked = await Booking.countDocuments({ workshop: id }).session(session);
      if (booked >= workshop.capacity) throw new HttpError(409, 'Workshop is full.');
      return new Booking(filter).save({ session });
    });
    response.status(201).json({ booking });
  } catch (error) {
    if (error.code === 11000) throw duplicate;
    throw error;
  }
}

async function listMine(request, response) {
  const bookings = await Booking.find({ member: request.userId })
    .populate('workshop', 'title description startDate capacity')
    .sort({ createdAt: -1, _id: -1 });
  response.json({ bookings });
}

async function cancel(request, response) {
  const { id } = request.params;
  validateId(id);
  const booking = await Booking.findOneAndDelete({ _id: id, member: request.userId });
  if (!booking) throw new HttpError(404, 'Booking not found.');
  response.sendStatus(204);
}

module.exports = { create, listMine, cancel };
