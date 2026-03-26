const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

exports.handler = async function(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: CORS_HEADERS, body: 'Method Not Allowed' };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error: {
          type: 'configuration_error',
          message: 'ANTHROPIC_API_KEY is not configured. Go to your Netlify site settings > Environment Variables and add your Anthropic API key. Get your key from https://console.anthropic.com/settings/keys'
        }
      })
    };
  }

  if (!apiKey.startsWith('sk-ant-')) {
    return {
      statusCode: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error: {
          type: 'configuration_error',
          message: 'Invalid API key format. Your ANTHROPIC_API_KEY does not appear to be a valid Anthropic API key (should start with "sk-ant-").'
        }
      })
    };
  }

  try {
    const body = JSON.parse(event.body);
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify(body)
    });

    const data = await response.json();

    if (data.error) {
      const msg = (data.error.message || '').toLowerCase();
      if (msg.includes('credit') || msg.includes('balance') || msg.includes('billing') || msg.includes('payment')) {
        data.error.message = (data.error.message || '') + ' — To add API credits, visit https://console.anthropic.com/settings/billing';
      } else if (msg.includes('invalid x-api-key') || msg.includes('authentication') || msg.includes('unauthorized')) {
        data.error.message = (data.error.message || '') + ' — Make sure your ANTHROPIC_API_KEY environment variable contains a valid key from https://console.anthropic.com/settings/keys';
      }
    }

    return {
      statusCode: response.status,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: { message: err.message } })
    };
  }
};
