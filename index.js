// index.js
const express = require('express')
const cors = require('cors')
const { MongoClient, ServerApiVersion } = require('mongodb');
require('dotenv').config();
const { ObjectId } = require('mongodb');

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.w9jdjho.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    await client.connect();
    console.log("MongoDB connected!");

    const productsCollection = client.db('wholesaleB2B').collection('allproducts');

    app.post('/products', async (req, res) => {
      const product = req.body;
      if (!product.email) {
        return res.status(400).send({ message: 'Email is required to add a product' });
      }

      try {
        const result = await productsCollection.insertOne(product);
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to add product' });
      }
    });

    app.get('/products', async (req, res) => {
      try {
        const products = await productsCollection.find().toArray();
        res.send(products);
      } catch (err) {
        res.status(500).send({ message: 'Failed to fetch products' });
      }
    });

    app.get('/my-products', async (req, res) => {
      const email = req.query.email;
      if (!email) {
        return res.status(400).send({ message: 'Email is required' });
      }

      try {
        const products = await productsCollection.find({ email }).toArray();
        res.send(products);
      } catch (err) {
        res.status(500).send({ message: 'Failed to fetch user products' });
      }
    });

    // ✅ FIXED: Category route
  app.get('/categories', async (req, res) => {
  try {
    const categories = await productsCollection.aggregate([
      {
        $group: {
          _id: "$category"
        }
      },
      {
        $project: {
          _id: 0,
          category: "$_id"
        }
      },
      {
        $sort: {
          category: 1 // 🔁 ASCENDING order (A-Z)
        }
      }
    ]).toArray();

    res.send(categories.map(c => c.category));
  } catch (error) {
    console.error('Failed to get categories via aggregation:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});

// ✅ NEW: Products by Category route
app.get('/products-by-category/:category', async (req, res) => {
  const category = decodeURIComponent(req.params.category);
  try {
    const products = await productsCollection.find({ category }).toArray();
    res.send(products);
  } catch (error) {
    console.error('Failed to fetch products by category:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});

// Get single product by ID
app.get('/products/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const product = await productsCollection.findOne({ _id: new ObjectId(id) });
    res.send(product);
  } catch (err) {
    res.status(500).send({ message: 'Error fetching product' });
  }
});

// Purchase product (decrement main quantity)
app.post('/purchase/:id', async (req, res) => {
  const id = req.params.id;
  const { quantityToBuy } = req.body;

  try {
    const result = await productsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $inc: { quantity: -quantityToBuy } } // decrement the quantity
    );
    res.send(result);
  } catch (err) {
    res.status(500).send({ message: 'Error during purchase' });
  }
});





 // ✅ Home route
    app.get('/', (req, res) => {
      res.send('b2b wholesale cooking');
    });

    // ✅ ✅ Start server **after** routes are ready
    app.listen(port, () => {
      console.log(`b2b wholesale server is running on port ${port}`);
    });

  } catch (error) {
    console.error('Mongo connection error:', error);
  }
}

run().catch(console.dir);

