const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// ✅ Firebase Admin
// index.js
const admin = require('./firebase/firebaseAdmin'); // ✅ This is enough

// var serviceAccount = require("./firebase-admins-server-key.json");

// admin.initializeApp({
//   credential: admin.credential.cert(serviceAccount)
// });

// ✅ JWT Middleware
const verifyToken = require('./middleware/verifyToken');

// MongoDB connection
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
   // await client.connect();
    console.log("MongoDB connected!");
    const db = client.db('wholesaleB2B');

    const productsCollection = client.db('wholesaleB2B').collection('allproducts');

       const cartCollection = db.collection('userCart');

   app.post('/products', verifyToken, async (req, res) => {
  const product = req.body;

  // 🛡️ Check for valid email in token and body match
  if (!req.user?.email || req.user.email !== product.email) {
    return res.status(403).send({ message: 'Forbidden - Email mismatch or missing' });
  }

  // ✅ Convert numeric fields before inserting
  product.main_quantity = parseInt(product.main_quantity);
  product.minimum_selling_quantity = parseInt(product.minimum_selling_quantity);
  product.price = parseFloat(product.price);

  try {
    const result = await productsCollection.insertOne(product);
    res.send({ insertedId: result.insertedId });
  } catch (error) {
    console.error(" Error inserting product:", error);
    res.status(500).send({ message: 'Failed to add product' });
  }
});



    // Secure /products route with verifyToken middleware
app.get('/products', verifyToken, async (req, res) => {
  try {
    const products = await productsCollection.find().toArray();
    res.send(products);
  } catch (err) {
    res.status(500).send({ message: 'Failed to fetch products' });
  }
});

    app.get('/my-products', verifyToken, async (req, res) => {
  const email = req.query.email;

  if (req.user.email !== email) {
    return res.status(403).send({ message: 'Forbidden - Email mismatch' });
  }

  try {
    const products = await productsCollection.find({ email }).toArray();
    res.send(products);
  } catch (err) {
    res.status(500).send({ message: 'Failed to fetch user products' });
  }
});


    
    //  FIXED: Category route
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
          category: 1 //  ASCENDING order (A-Z)
        }
      }
    ]).toArray();

    res.send(categories.map(c => c.category));
  } catch (error) {
    console.error('Failed to get categories via aggregation:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});

//  NEW: Products by Category route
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
  const { quantityToBuy, buyerEmail, buyerName } = req.body;

  try {
    console.log(" Incoming Purchase Request", { id, quantityToBuy, buyerEmail, buyerName });

    if (!quantityToBuy || quantityToBuy <= 0) {
      return res.status(400).send({ message: "Invalid quantity to buy" });
    }

    const product = await productsCollection.findOne({ _id: new ObjectId(id) });
    console.log(" Product Found:", product);

    if (!product) {
      return res.status(404).send({ message: "Product not found" });
    }

    const currentQuantity = typeof product.main_quantity === 'string'
      ? parseInt(product.main_quantity)
      : product.main_quantity;

    if (currentQuantity < quantityToBuy) {
      return res.status(400).send({ message: "Not enough quantity available" });
    }

    //  Update product quantity
    await productsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { main_quantity: currentQuantity - quantityToBuy } }
    );

    //  Insert into userCart collection
    const cartItem = {
      productId: id,
      buyerEmail,
      buyerName,
      boughtQuantity: quantityToBuy,
      //date: new Date().toISOString(),
      name: product.name,
      brand: product.brand,
      image: product.image,
      description: product.short_description,
      category: product.category,
      date: new Date().toISOString(),
minimum_buying_quantity: product.minimum_selling_quantity

    };

    const cartInsertResult = await cartCollection.insertOne(cartItem);
    console.log(" Cart item inserted:", cartInsertResult.insertedId);

    res.send({ success: true, insertedId: cartInsertResult.insertedId });
  } catch (error) {
    console.error(" Error in /purchase route:", error);
    res.status(500).send({ message: "Internal Server Error" });
  }
});






// Fetch products bought by logged-in user
// GET cart items route
   // ✅ Secure: Fetch cart items for logged-in user only
app.get('/cart', verifyToken, async (req, res) => {
  const email = req.query.email;

  if (!email || req.user.email !== email) {
    return res.status(403).send({ message: 'Forbidden - Email mismatch or missing' });
  }

  try {
    const cartItems = await cartCollection.find({ buyerEmail: email }).toArray();
    res.send(cartItems);
  } catch (error) {
    console.error('Error fetching cart items:', error);
    res.status(500).send({ message: 'Failed to fetch cart items' });
  }
});

// ✅ Secure: Remove cart item and restore quantity
app.delete('/cart/:id', verifyToken, async (req, res) => {
  const cartId = req.params.id;

  try {
    const cartItem = await cartCollection.findOne({ _id: new ObjectId(cartId) });

    if (!cartItem) {
      return res.status(404).send({ message: 'Cart item not found' });
    }

    // 🛡️ Ensure only the buyer can remove their own cart item
    if (req.user.email !== cartItem.buyerEmail) {
      return res.status(403).send({ message: 'Forbidden - Not your cart item' });
    }

    // Restore quantity in products collection
    await productsCollection.updateOne(
      { _id: new ObjectId(cartItem.productId) },
      { $inc: { main_quantity: cartItem.boughtQuantity } }
    );

    // Delete cart item
    const result = await cartCollection.deleteOne({ _id: new ObjectId(cartId) });
    res.send(result);
  } catch (error) {
    console.error('Error deleting cart item:', error);
    res.status(500).send({ message: 'Failed to remove cart item' });
  }
});




// Update a product by ID
app.put('/products/:id', async (req, res) => {
  const id = req.params.id;
  const updatedProduct = req.body;

  try {
    const result = await productsCollection.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          image: updatedProduct.image,
          name: updatedProduct.name,
          brand: updatedProduct.brand,
          category: updatedProduct.category,
          rating: updatedProduct.rating,
          short_description: updatedProduct.short_description,
          main_quantity: updatedProduct.main_quantity,
          minimum_selling_quantity: updatedProduct.minimum_selling_quantity,
        }
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).send({ message: 'Product not found' });
    }

    res.send({ message: 'Product updated successfully' });
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).send({ message: 'Failed to update product' });
  }
});




 //  Home route
    app.get('/', (req, res) => {
      res.send('b2b wholesale cooking');
    });

    //  Start server **after** routes are ready
    app.listen(port, () => {
      console.log(`b2b wholesale server is running on port ${port}`);
    });

  } catch (error) {
    console.error('Mongo connection error:', error);
  }
}

run().catch(console.dir);

