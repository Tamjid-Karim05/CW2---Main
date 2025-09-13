import express from 'express';
import bodyParser from 'body-parser';
import { MongoClient, ObjectId } from 'mongodb';
import session from 'express-session';
import cors from 'cors';
import fileUpload from 'express-fileupload';
import fetch from 'node-fetch';



const app = express();
const port = 8080;
const studentId = 'M00948372';

// MongoDB Connection String
const mongoUri = "mongodb+srv://test:123@cluster0.msoxg.mongodb.net/"; 

app.use(bodyParser.json());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(fileUpload());
app.use(cors());
app.use(
  session({
    secret: 'animeSpotSecret',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false },
  })
);

//Static files 
app.use(express.static('public'));
app.use('/images', express.static('public/images'));

// MongoDB Connection
const client = new MongoClient(mongoUri);
let db;

client.connect().then(() => {
  db = client.db('animeSpot');
  console.log('Connected to MongoDB');
}).catch((err) => {
  console.error('Failed to connect to MongoDB:', err);
});

// Routes

// Registration
app.post(`/${studentId}/users`, async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ success: false, message: "All fields are required." });
    }

    // Validate password criteria
    const hasUppercase = /[A-Z]/.test(password);
    const hasNumber = /\d/.test(password);
    if (!hasUppercase || !hasNumber) {
      return res.status(400).json({ success: false, message: "Password must contain at least one uppercase letter and one number." });
    }

    const existingUser = await db.collection('users').findOne({ username });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "Username already exists." });
    }

    const result = await db.collection('users').insertOne({ username, email, password });
    res.json({ success: true, userId: result.insertedId });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});


// Login
app.post(`/${studentId}/login`, async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await db.collection('users').findOne({ username, password });
    if (user) {
      req.session.userId = user._id.toString();
      res.json({ success: true });
    } else {
      res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get(`/${studentId}/login`, (req, res) => {
  if (req.session.userId) {
    res.json({ loggedIn: true, userId: req.session.userId });
  } else {
    res.json({ loggedIn: false });
  }
});

app.delete(`/${studentId}/login`, (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// Post Content
app.post(`/${studentId}/contents`, async (req, res) => {
  try {
    const { content } = req.body;

    // Ensure user is logged in
    if (!req.session.userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    // Ensure at least content or an image is provided
    if (!content && !req.files?.image) {
      return res.status(400).json({ success: false, message: 'Content or image is required.' });
    }

    // Handle image upload
    let imagePath = null;
    if (req.files && req.files.image) {
      const image = req.files.image;
      const imageFileName = `${Date.now()}_${image.name}`;

      // Uses a static directory for storing images
      const uploadPath = `public/images/${imageFileName}`;
      await image.mv(uploadPath); 

      imagePath = `/images/${imageFileName}`; 
    }

    // Check for duplicate posts
    const existingPost = await db.collection('contents').findOne({
      userId: req.session.userId,
      content,
      createdAt: { $gte: new Date(Date.now() - 60000) }, 
    });

    if (existingPost) {
      return res.status(400).json({ success: false, message: 'Duplicate post detected.' });
    }

    // Create the post in the database
    const postData = {
      content,
      image: imagePath, 
      userId: req.session.userId,
      comments: [],
      likes: [],
      createdAt: new Date(),
    };

    const result = await db.collection('contents').insertOne(postData);

    // Send notifications to followers
    const followers = await db.collection('follows').find({ followeeId: req.session.userId }).toArray();
    const notifications = followers.map(follower => ({
      userId: follower.followerId,
      posterId: req.session.userId,
      content: content || `${req.session.username} just posted!`, 
      image: imagePath, 
      read: false,
      createdAt: new Date(),
    }));
    

    if (notifications.length > 0) {
      await db.collection('notifications').insertMany(notifications);
    }

    res.json({ success: true, contentId: result.insertedId });
  } catch (error) {
    console.error('Error handling post content:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Add Comment to a Post
app.post(`/${studentId}/contents/:postId/comments`, async (req, res) => {
  try {
      const { postId } = req.params;
      const { comment } = req.body;

      if (!req.session.userId) {
          return res.status(401).json({ success: false, message: 'Unauthorized' });
      }

      if (!comment) {
          return res.status(400).json({ success: false, message: 'Comment cannot be empty.' });
      }

      const post = await db.collection('contents').findOne({ _id: new ObjectId(postId) });
      if (!post) {
          return res.status(404).json({ success: false, message: 'Post not found.' });
      }

      const user = await db.collection('users').findOne({ _id: new ObjectId(req.session.userId) });

      const newComment = {
          userId: req.session.userId,
          comment,
          createdAt: new Date(),
      };

      await db.collection('contents').updateOne(
          { _id: new ObjectId(postId) },
          { $push: { comments: newComment } }
      );

      res.json({
          success: true,
          message: 'Comment added successfully.',
          comment: {
              ...newComment,
              username: user.username,
              profilePicture: user.profilePicture || "/images/default-profile.png",
          },
      });
  } catch (error) {
      res.status(500).json({ success: false, message: error.message });
  }
});

// Route to fetch a post and its details, including comments with usernames and profile pictures
app.get(`/${studentId}/contents/:postId`, async (req, res) => {
  try {
    const { postId } = req.params;

    
    if (!ObjectId.isValid(postId)) {
      return res.status(400).json({ success: false, message: "Invalid postId format." });
    }

    const post = await db.collection('contents').findOne({ _id: new ObjectId(postId) });
    if (!post) {
      return res.status(404).json({ success: false, message: "Post not found." });
    }

  
    const user = await db.collection('users').findOne({ _id: new ObjectId(post.userId) });

    
    const commentsWithUsernames = await Promise.all(
      post.comments.map(async (comment) => {
        const commentUser = await db.collection('users').findOne({ _id: new ObjectId(comment.userId) });
        return {
          ...comment,
          username: commentUser ? commentUser.username : "Unknown User",
          profilePicture: commentUser?.profilePicture || "/images/default-profile.png",
        };
      })
    );

    res.json({
      success: true,
      post: {
        ...post,
        username: user ? user.username : "Unknown User",
        comments: commentsWithUsernames,
      },
    });
  } catch (error) {
    console.error("Error fetching post:", error);
    res.status(500).json({ success: false, message: "Internal server error." });
  }
});

// Like a Post
app.post(`/${studentId}/contents/:postId/like`, async (req, res) => {
  try {
    const { postId } = req.params;

    if (!req.session.userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const post = await db.collection('contents').findOne({ _id: new ObjectId(postId) });
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const hasLiked = post.likes.includes(req.session.userId);

    if (hasLiked) {
      // Unlike the post
      await db.collection('contents').updateOne(
        { _id: new ObjectId(postId) },
        { $pull: { likes: req.session.userId } }
      );
      return res.json({ success: true, liked: false });
    } else {
      // Like the post
      await db.collection('contents').updateOne(
        { _id: new ObjectId(postId) },
        { $addToSet: { likes: req.session.userId } }
      );
      return res.json({ success: true, liked: true });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});


//Contents
app.get(`/${studentId}/contents`, async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ success: false });

    // Fetch posts with followee and user IDs
    const followers = await db.collection('follows').find({ followerId: req.session.userId }).toArray();
    const followeeIds = followers.map(f => f.followeeId);
    const userIdsToFetch = [...followeeIds, req.session.userId];

    const posts = await db.collection('contents')
      .find({ userId: { $in: userIdsToFetch } })
      .sort({ createdAt: -1 })
      .toArray();

      const postsWithUsernames = await Promise.all(
        posts.map(async post => {
            const user = await db.collection('users').findOne({ _id: new ObjectId(post.userId) });
            return {
                ...post,
                username: user ? user.username : "Unknown User",
                profilePicture: user ? user.profilePicture || "/images/default-profile.png" : "/images/default-profile.png",
                likeCount: post.likes.length,
            };
        })
    );
    

    res.json({ success: true, contents: postsWithUsernames });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

//Search for contents 
app.get(`/${studentId}/contents/search`, async (req, res) => {
  const query = req.query.q;

  
  if (!query || query.trim() === "") {
    return res.status(400).json({ success: false, message: "No search query provided." });
  }

  try {
    
    const matchingContents = await db.collection("contents").find({
      content: { $regex: query, $options: "i" } 
    }).toArray();

   
    if (matchingContents.length === 0) {
      return res.status(404).json({ success: false, message: "No matching content found." });
    }

    res.json({ success: true, contents: matchingContents });
  } catch (error) {
    console.error("Error performing search:", error.message);
    res.status(500).json({ success: false, message: "Internal server error." });
  }
});


//Search for users
app.get(`/${studentId}/users/search`, async (req, res) => {
  try {
      const query = req.query.q;

      if (!req.session.userId) {
          return res.status(401).json({ success: false, message: "Unauthorized" });
      }

      if (!query) {
          return res.status(400).json({ success: false, message: "No search query provided." });
      }

      const users = await db.collection("users").find({
          username: { $regex: query, $options: "i" },
          _id: { $ne: new ObjectId(req.session.userId) } 
      }).toArray();

      const usersWithContent = await Promise.all(users.map(async (user) => {
          const userContents = await db.collection("contents").find({ userId: user._id.toString() }).toArray();
          return {
              username: user.username,
              profilePicture: user.profilePicture || '/images/default-profile.png',
              contents: userContents,
          };
      }));

      res.json({ success: true, users: usersWithContent });
  } catch (error) {
      console.error("Error in /users/search:", error);
      res.status(500).json({ success: false, message: "Server error." });
  }
});


// Search
app.get(`/${studentId}/search`, async (req, res) => {
  const query = req.query.q;
  if (!query) return res.status(400).json({ success: false, message: "No search query provided." });

  const users = await db.collection('users').find({ username: { $regex: query, $options: "i" } }).toArray();
  res.json({ success: true, users });
});

// Search for contents
app.get(`/${studentId}/contents/search`, async (req, res) => {
  const query = req.query.q;

  
  if (!query) {
    return res.status(400).json({ success: false, message: "No search query provided." });
  }

  try {
    
    const contents = await db.collection("contents")
      .find({ content: { $regex: query, $options: "i" } }) 
      .toArray();

    if (contents.length === 0) {
      return res.status(404).json({ success: false, message: "No matching content found." });
    }

   
    const contentsWithUsernames = await Promise.all(
      contents.map(async (content) => {
        let username = "Unknown User";

        if (content.userId && ObjectId.isValid(content.userId.toString())) {
          const user = await db.collection("users").findOne({ _id: new ObjectId(content.userId) });
          username = user ? user.username : "Unknown User";
        }

        return {
          ...content,
          username,
        };
      })
    );

    res.json({ success: true, contents: contentsWithUsernames });

  } catch (error) {
    console.error("Error during search operation:", error.message);
    res.status(500).json({ success: false, message: "Internal server error." });
  }
});

// Follow a user
app.post(`/${studentId}/follow`, async (req, res) => {
  try {
    const { username } = req.body;
    if (!req.session.userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const userToFollow = await db.collection('users').findOne({ username });
    if (!userToFollow) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (userToFollow._id.toString() === req.session.userId) {
      return res.status(400).json({ success: false, message: "You cannot follow yourself." });
    }

    const existingFollow = await db.collection('follows').findOne({
      followerId: req.session.userId,
      followeeId: userToFollow._id.toString(),
    });

    if (existingFollow) {
      return res.status(400).json({ success: false, message: 'Already following this user.' });
    }

    await db.collection('follows').insertOne({
      followerId: req.session.userId,
      followeeId: userToFollow._id.toString(),
    });

    res.json({ success: true, message: `Now following ${username}.` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE follow endpoint to unfollow a user
app.delete(`/${studentId}/follow`, async (req, res) => {
  try {
    const { username } = req.body; 

    if (!req.session.userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const userToUnfollow = await db.collection('users').findOne({ username });
    if (!userToUnfollow) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const followEntry = await db.collection('follows').findOneAndDelete({
      followerId: req.session.userId,
      followeeId: userToUnfollow._id.toString(),
    });

    if (!followEntry.value) {
      return res.status(400).json({ success: false, message: 'You are not following this user.' });
    }

    res.json({ success: true, message: `You have unfollowed ${username}.` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Fetch following list
app.get(`/${studentId}/following`, async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const follows = await db.collection('follows').find({ followerId: req.session.userId }).toArray();
    const following = await Promise.all(
      follows.map(async (follow) => {
        const user = await db.collection('users').findOne({ _id: new ObjectId(follow.followeeId) });
        return user ? { username: user.username, userId: user._id } : null;
      })
    );

    res.json({ success: true, following: following.filter(Boolean) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Profile Picture Upload
app.post(`/${studentId}/profile/picture`, async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    if (!req.files || !req.files.profilePicture) {
      return res.status(400).json({ success: false, message: "No file uploaded." });
    }

    const profilePicture = req.files.profilePicture;
    const imageFileName = `${Date.now()}_${profilePicture.name}`;
    const uploadPath = `public/images/${imageFileName}`; 

   
    await profilePicture.mv(uploadPath);

    const imagePath = `/images/${imageFileName}`; 

    // Update user's profile picture in the database
    await db.collection('users').updateOne(
      { _id: new ObjectId(req.session.userId) },
      { $set: { profilePicture: imagePath } }
    );

    res.json({ success: true, profilePicture: imagePath });
  } catch (error) {
    console.error("Profile picture upload failed:", error);
    res.status(500).json({ success: false, message: "Failed to upload profile picture." });
  }
});

// Fetch Profile Information
app.get(`/${studentId}/profile`, async (req, res) => {
  try {
      if (!req.session.userId) {
          return res.status(401).json({ success: false, message: 'Unauthorized' });
      }

      const user = await db.collection('users').findOne({ _id: new ObjectId(req.session.userId) });
      const followersCount = await db.collection('follows').countDocuments({ followeeId: req.session.userId });
      const followingCount = await db.collection('follows').countDocuments({ followerId: req.session.userId });

      res.json({
          success: true,
          followers: followersCount,
          following: followingCount,
          profilePicture: user.profilePicture || '/images/default-profile.png',
      });
  } catch (error) {
      res.status(500).json({ success: false, message: error.message });
  }
});

// Notifications
app.get(`/${studentId}/notifications`, async (req, res) => {
  try {
      if (!req.session.userId) {
          return res.status(401).json({ success: false, message: "Unauthorized" });
      }

      const notifications = await db.collection("notifications")
          .find({ userId: req.session.userId })
          .sort({ createdAt: -1 })
          .toArray();

      const notificationsWithDetails = await Promise.all(
          notifications.map(async (notification) => {
              const user = await db.collection("users").findOne({ _id: new ObjectId(notification.posterId) });
              return {
                  ...notification,
                  username: user?.username || "Unknown User",
                  profilePicture: user?.profilePicture || "/images/default-profile.png",
                  content: `${user?.username || "Someone"} just posted!`, 
              };
          })
      );

      res.json({ success: true, notifications: notificationsWithDetails });
  } catch (error) {
      console.error("Error fetching notifications:", error);
      res.status(500).json({ success: false, message: error.message });
  }
});

// Fetch Anime Data
app.get(`/${studentId}/anime`, async (req, res) => {
  try {
    const { query } = req.query;

    if (!query) {
      return res.status(400).json({ success: false, message: "Query parameter is required." });
    }

    // Fetch data from a third-party anime API (e.g., Jikan API)
    const response = await fetch(`https://api.jikan.moe/v4/anime?q=${query}`);
    const data = await response.json();

    if (data && data.data && data.data.length > 0) {
      // Simplify the data before sending it to the client
      const simplifiedData = data.data.map(anime => ({
        title: anime.title,
        imageUrl: anime.images.jpg.image_url,
        synopsis: anime.synopsis,
        episodes: anime.episodes,
        score: anime.score,
      }));

      res.json({ success: true, anime: simplifiedData });
    } else {
      res.json({ success: false, message: "No anime found." });
    }
  } catch (error) {
    console.error("Error fetching anime data:", error);
    res.status(500).json({ success: false, message: "Failed to fetch anime data." });
  }
});


// Start Server
app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
