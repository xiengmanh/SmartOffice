module.exports = adapter => ({ list: () => adapter.rooms(), detail: id => adapter.room(id) });
