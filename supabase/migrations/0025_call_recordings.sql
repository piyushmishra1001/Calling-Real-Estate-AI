-- Carrier recording of a call (Plivo). The link stays server-side; people play it through the app, which checks they may see the call.
alter table calls add column if not exists recording_url text, add column if not exists recording_seconds integer;
