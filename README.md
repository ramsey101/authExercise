# Workshop Booking API

A CommonJS Express API for browsing community workshops, booking places, and managing listings. MongoDB stores accounts, workshops, and bookings through Mongoose.

## Run locally

1. Install Node.js 22.13 or newer and run `npm ci`.
2. Start MongoDB as a replica set or use a MongoDB deployment that supports transactions. For a disposable local replica set with Docker, run:

   ```sh
   docker run --rm -d --name workshop-mongo -p 127.0.0.1:27017:27017 mongo:8 --replSet rs0 --bind_ip_all
   docker exec workshop-mongo mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
   ```

   Wait for the replica set to elect a primary. If the initialization command reports a connection error, retry it once MongoDB finishes starting.
3. Copy `.env.example` to `.env`. Set `MONGODB_URI` to the connection string and `JWT_SECRET` to a randomly generated secret of at least 32 bytes. Run `openssl rand -hex 32` to generate one. `PORT` defaults to 3000. For the local Docker setup, use `mongodb://127.0.0.1:27017/workshop_booking?replicaSet=rs0&directConnection=true`.
4. Run `npm start`. The server prints its port after MongoDB connects and the indexes are ready.

To provision staff locally, register the intended account through the API, then run `npm run staff:promote -- staff@example.test` with database access. Sign in to obtain a token. Authorization reads the current account role from MongoDB on each role-restricted request.

## API

Send JSON request bodies with `Content-Type: application/json`. For private routes, send `Authorization: Bearer <token>`. All error responses carry an `error` message. A missing, invalid, or expired token returns 401 on protected routes. An authenticated account with the wrong role receives 403 on role-restricted routes.

| Method and path | Access | Expected responses |
| --- | --- | --- |
| `POST /api/auth/register` | Public | 201 with `user`. 400 for invalid fields. 409 for an existing email. |
| `POST /api/auth/login` | Public | 200 with `token` and `user`. 400 for invalid fields. 401 for invalid credentials. |
| `GET /api/workshops` | Public | 200 with `workshops`, listed by start date. |
| `POST /api/workshops` | Staff | 201 with `workshop`. 400 for invalid fields. 401 or 403 for access errors. |
| `PATCH /api/workshops/:id` | Staff | 200 with `workshop`. 400 for invalid input or ID, 401 or 403 for access errors, 404 for a missing workshop, and 409 if capacity would fall below bookings already held. |
| `POST /api/workshops/:id/bookings` | Member | 201 with `booking`. 400 for an invalid ID, 401 or 403 for access errors, 404 for a missing workshop, and 409 if it has started, is full, or is already booked by the member. |
| `GET /api/bookings/mine` | Member | 200 with `bookings` for the caller and their workshop details. 401 or 403 for access errors. |
| `DELETE /api/bookings/:id` | Booking owner | 204. 400 for an invalid ID, 401 for an access error, or 404 if the caller has no booking with that ID. |

Registration requires `name`, `email`, and `password`. Login requires `email` and `password`. Names are trimmed. Emails are trimmed and lowercased. Passwords require at least eight characters and fit within bcrypt’s 72-byte limit. Public registration always assigns the member role. Tokens expire after one hour.

Workshop creation requires nonblank `title` and `description`, a `startDate`, and a positive integer `capacity`. Updates may include any subset of those fields. Send a date as YYYY-MM-DD (midnight UTC) or an ISO 8601 timestamp with seconds and an explicit timezone. Staff can manage past listings. The public list includes future listings only, and listings stop accepting bookings at their start time. Members can review and cancel past bookings. Each cancellation deletes the booking and frees its place.

Booking creation needs only the workshop ID in the path. The API takes the member and workshop creator from the authenticated request. Individual bookings have no read route. Members see their bookings through the scoped list.

## Design

- `src/server.js` loads environment configuration, connects to MongoDB, and starts the HTTP listener. `src/app.js` configures JSON parsing, mounts routes, and sets up error handling.
- `src/routes` maps paths to middleware and controllers. Authentication verifies the signed JWT and attaches the user ID. Role middleware checks that user’s current account before calling the controller.
- `src/controllers` validates inputs, coordinates database operations, and sends responses. `src/models` defines schema validation and relationships. A user can create multiple workshop listings or make multiple bookings. Each booking links one member and one workshop.
- Unique indexes protect normalized emails and member–workshop pairs. Booking transactions and workshop edits take a write lock on the same workshop document before checking capacity. Concurrent requests retry against current data, so the final place can only go to one member. [MongoDB transaction documentation](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)

## Verify

Set `TEST_MONGODB_URI` to a replica set connection with permission to create and drop a database. Run `npm test`. The integration test creates a uniquely named database and drops it afterward. Without `TEST_MONGODB_URI`, the startup test runs and the integration test is skipped.

The suite checks successful and conflicting registration, normalized email, password hashing and response safety, staff provisioning, login errors, token validation, public workshop listings, role enforcement, invalid input, past workshops, booking ownership, cancellation, concurrent requests for the last seat, and capacity edits.

To repeat the core scenario manually, provision one staff account and register two members. As staff, create a future workshop with capacity one. As member A, book it twice and expect 201 then 409. Member B receives 409 while it is full. After member A cancels, member B can book the freed place. Member A’s list excludes B’s booking, and A’s attempt to cancel it returns 404.
