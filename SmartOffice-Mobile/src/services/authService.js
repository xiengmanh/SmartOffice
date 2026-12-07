module.exports = adapter => ({ login: input => adapter.login(input), profile: () => adapter.profile() });
