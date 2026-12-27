-- Assamese and Nepali (spoken by Plivo's Koyal voices) join the call languages.
alter table agent_training drop constraint if exists agent_training_language_check;
alter table agent_training add constraint agent_training_language_check
  check (language in ('en-IN', 'hi-IN', 'mr-IN', 'kn-IN', 'gu-IN', 'bn-IN', 'ta-IN', 'te-IN', 'ml-IN', 'pa-IN', 'od-IN', 'as-IN', 'ne-IN'));
