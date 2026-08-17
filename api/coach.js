module.exports = async function handler(req, res) {
    // CORS Headers
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader(
        'Access-Control-Allow-Headers',
        'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: { message: "Method not allowed" } });
    }

    const { messages } = req.body;

    // Use OpenRouter API Key
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ error: { message: "OPENROUTER_API_KEY is not configured on the server." } });
    }

    try {
        const response = await fetch(`https://openrouter.ai/api/v1/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`,
                'HTTP-Referer': 'https://life-ledger-mauve.vercel.app',
                'X-Title': 'Life Ledger'
            },
            body: JSON.stringify({
                model: 'nvidia/nemotron-3-super-120b-a12b',
                messages: messages
            })
        });

        if (!response.ok) {
            const err = await response.json();
            return res.status(response.status).json(err);
        }

        const data = await response.json();
        return res.status(200).json(data);
    } catch (error) {
        console.error("Serverless OpenRouter Proxy error:", error);
        return res.status(500).json({ error: { message: error.message } });
    }
};
