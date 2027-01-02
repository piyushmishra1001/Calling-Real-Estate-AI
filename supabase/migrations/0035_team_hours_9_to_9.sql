-- Team hours default to 9 AM to 9 PM IST (an admin can change them per project in "Train how Riya talks").
alter table agent_training alter column hours_start set default 9;
alter table agent_training alter column hours_end set default 21;
alter table agent_training alter column cutoff_minutes set default 1200; -- after 8 PM, offer tomorrow
-- Only rows still on the old untouched defaults move; anything an admin customised stays as they set it.
update agent_training set hours_start = 9, hours_end = 21, cutoff_minutes = 1200
 where hours_start = 10 and hours_end = 19 and cutoff_minutes = 1050;
