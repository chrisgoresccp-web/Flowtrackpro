exports.handler = async function (event) {
  var scriptUrl = process.env.SCRIPT_URL || '';
  console.log('[get-config] SCRIPT_URL is', scriptUrl ? 'set (' + scriptUrl.length + ' chars)' : 'NOT SET');
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      },
      body: '',
    };
  }
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
    body: JSON.stringify({ scriptUrl: scriptUrl }),
  };
};
