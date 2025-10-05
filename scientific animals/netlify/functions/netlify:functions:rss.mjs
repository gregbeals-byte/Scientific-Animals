// netlify/functions/rss.mjs
import Parser from 'rss-parser';
import fetch from 'node-fetch';

const parser = new Parser({
  timeout: 10000,
  headers: {
    'User-Agent': 'Scientific Animals Educational Site/1.0'
  }
});

// RSS feeds for kid-friendly environmental content
const RSS_FEEDS = [
  {
    url: 'https://climatekids.nasa.gov/rss/',
    source: 'NASA Climate Kids',
    topic: 'climate'
  },
  {
    url: 'https://www.epa.gov/students/rss.xml',
    source: 'US EPA (Students)',
    topic: 'education'
  },
  {
    url: 'https://www.nwf.org/Education/RSS',
    source: 'National Wildlife Federation',
    topic: 'wildlife'
  },
  {
    url: 'https://www.nature.org/en-us/newsroom/rss-feeds/',
    source: 'The Nature Conservancy',
    topic: 'forests'
  }
];

// Fallback content for when RSS feeds fail
const FALLBACK_CONTENT = [
  {
    title: "How Do Animals Adapt to Climate Change?",
    source: "NASA Climate Kids",
    link: "https://climatekids.nasa.gov/animals-climate/",
    isoDate: new Date().toISOString(),
    topic: "climate"
  },
  {
    title: "Ocean Animals and Their Habitats",
    source: "Smithsonian Ocean Portal",
    link: "https://ocean.si.edu/ocean-life/ocean-animals",
    isoDate: new Date().toISOString(),
    topic: "oceans"
  },
  {
    title: "Forest Wildlife Protection",
    source: "Earth Rangers Homeroom",
    link: "https://www.earthrangers.com/",
    isoDate: new Date().toISOString(),
    topic: "wildlife"
  },
  {
    title: "How Trees Help Our Planet",
    source: "US EPA (Students)",
    link: "https://www.epa.gov/students",
    isoDate: new Date().toISOString(),
    topic: "forests"
  },
  {
    title: "What Kids Can Do for the Environment",
    source: "NEEF",
    link: "https://www.neefusa.org/",
    isoDate: new Date().toISOString(),
    topic: "education"
  }
];

const SOURCE_TOPIC = {
  "NASA Climate Kids": "climate",
  "Earth.Org Kids": "climate",
  "Smithsonian Ocean Portal": "oceans",
  "US EPA (Students)": "education",
  "US EPA (Planet Protectors)": "education",
  "US EPA (Watershed Kids' Corner)": "oceans",
  "Earth Rangers Homeroom": "wildlife",
  "National Wildlife Federation": "wildlife",
  "The Nature Conservancy": "forests",
  "NEEF": "education",
  "Sustainability Websites for Kids": "education"
};

async function fetchFeed(feedConfig) {
  try {
    const feed = await parser.parseURL(feedConfig.url);
    return feed.items.map(item => ({
      title: item.title,
      link: item.link,
      isoDate: item.isoDate,
      source: feedConfig.source,
      topic: SOURCE_TOPIC[feedConfig.source] || feedConfig.topic
    }));
  } catch (error) {
    console.warn(`Failed to fetch ${feedConfig.source}:`, error.message);
    return [];
  }
}

export const handler = async (event, context) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
    'Cache-Control': 'public, max-age=300' // 5 minute cache
  };

  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers,
      body: ''
    };
  }

  try {
    const topic = event.queryStringParameters?.topic || 'all';
    
    // Try to fetch from RSS feeds
    const feedPromises = RSS_FEEDS.map(feedConfig => fetchFeed(feedConfig));
    const feedResults = await Promise.allSettled(feedPromises);
    
    let allItems = [];
    feedResults.forEach(result => {
      if (result.status === 'fulfilled') {
        allItems.push(...result.value);
      }
    });

    // If no items from RSS, use fallback content
    if (allItems.length === 0) {
      allItems = FALLBACK_CONTENT;
    }

    // Filter by topic if specified
    if (topic !== 'all') {
      allItems = allItems.filter(item => item.topic === topic);
    }

    // Sort by date (newest first) and limit to 20 items
    allItems.sort((a, b) => new Date(b.isoDate) - new Date(a.isoDate));
    allItems = allItems.slice(0, 20);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        items: allItems,
        fetchedAt: new Date().toISOString(),
        topic: topic
      })
    };

  } catch (error) {
    console.error('RSS function error:', error);
    
    // Return fallback content on error
    let items = FALLBACK_CONTENT;
    const topic = event.queryStringParameters?.topic || 'all';
    
    if (topic !== 'all') {
      items = items.filter(item => item.topic === topic);
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        items: items,
        fetchedAt: new Date().toISOString(),
        topic: topic,
        fallback: true
      })
    };
  }
};