/**
 * Run every test in UTC so date and time assertions do not depend on the
 * timezone of the machine running Jest. CI already runs in UTC.
 */
module.exports = async () => {
  process.env.TZ = 'UTC';
};
