-- Which voice persona and language a project's calls use. Riya stays the default.
alter table agent_training
  add column if not exists agent text not null default 'riya' check (agent in ('riya', 'arjun', 'meera')),
  add column if not exists language text not null default 'en-IN' check (language in ('en-IN', 'hi-IN', 'mr-IN', 'kn-IN', 'gu-IN', 'bn-IN'));
