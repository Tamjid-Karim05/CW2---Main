document.addEventListener("DOMContentLoaded", () => {
    const apiBase = "http://localhost:8080/M00948372";

    // Utility function for API requests
    async function apiRequest(path, method = "GET", body = null) {
        const options = { method, headers: { "Content-Type": "application/json" } };
        if (body) options.body = JSON.stringify(body);
    
        try {
            const response = await fetch(`${apiBase}${path}`, options);
            if (!response.ok) {
                const errorMessage = await response.text();
                throw new Error(errorMessage);
            }
            return await response.json();
        } catch (error) {
            console.error("API request failed:", error);
            return { success: false, message: error.message };
        }
    }
    

    // DOM Elements
    const passwordField = document.getElementById("register-password");
    const confirmPasswordField = document.getElementById("confirm-password");
    const passwordFeedback = document.getElementById("password-strength-contentsback");
    const registerErrorFeedback = document.getElementById("register-error-contentsback");
    const searchInput = document.getElementById("search-input");
    const searchResults = document.getElementById("search-results");
    const followList = document.getElementById("follow-list");

    // Password validation
    passwordField.addEventListener("input", () => {
        const password = passwordField.value;
        const hasUppercase = /[A-Z]/.test(password);
        const hasNumber = /\d/.test(password);

        if (hasUppercase && hasNumber) {
            passwordField.classList.add("is-valid");
            passwordField.classList.remove("is-invalid");
            passwordFeedback.classList.add("d-none");
        } else {
            passwordField.classList.add("is-invalid");
            passwordField.classList.remove("is-valid");
            passwordFeedback.classList.remove("d-none");
        }
    });

    // Confirm password match
    confirmPasswordField.addEventListener("input", () => {
        if (passwordField.value === confirmPasswordField.value) {
            confirmPasswordField.classList.add("is-valid");
            confirmPasswordField.classList.remove("is-invalid");
        } else {
            confirmPasswordField.classList.add("is-invalid");
            confirmPasswordField.classList.remove("is-valid");
        }
    });

    // Handle registration
    document.getElementById("register-submit-btn").addEventListener("click", async () => {
        const username = document.getElementById("register-username").value.trim();
        const email = document.getElementById("register-email").value.trim();
        const password = passwordField.value.trim();
        const confirmPassword = confirmPasswordField.value.trim();
    
        const successFeedback = document.getElementById("register-success-feedback");
        const errorFeedback = document.getElementById("register-error-contentsback");
    
        // Clear previous messages
        successFeedback.textContent = '';
        successFeedback.classList.add("d-none");
        errorFeedback.textContent = '';
        errorFeedback.classList.add("d-none");
    
        if (!username || !email || !password || !confirmPassword) {
            errorFeedback.textContent = "All fields are required.";
            errorFeedback.classList.remove("d-none");
            return;
        }
    
        if (password !== confirmPassword) {
            errorFeedback.textContent = "Passwords do not match.";
            errorFeedback.classList.remove("d-none");
            return;
        }
    
        try {
            const result = await apiRequest("/users", "POST", { username, email, password });
            if (result.success) {
                successFeedback.textContent = "Registration successful!";
                successFeedback.classList.remove("d-none");
                // Clear form fields
                document.getElementById("register-username").value = '';
                document.getElementById("register-email").value = '';
                passwordField.value = '';
                confirmPasswordField.value = '';
            } else {
                throw new Error(result.message); // Only throw the error message
            }
        } catch (error) {
            errorFeedback.textContent = error.message; // Display just the error message
            errorFeedback.classList.remove("d-none");
        }
    });
    
    

    // Handle login
    document.getElementById("login-submit-btn").addEventListener("click", async () => {
        const username = document.getElementById("login-username").value.trim();
        const password = document.getElementById("login-password").value.trim();
        const feedback = document.getElementById("login-feedback");
    
        // Clear previous feedback
        feedback.textContent = '';
        feedback.classList.add('d-none');
    
        if (!username || !password) {
            feedback.textContent = "All fields are required.";
            feedback.classList.remove('d-none');
            return;
        }
    
        try {
            const result = await apiRequest("/login", "POST", { username, password });
            if (result.success) {
                feedback.textContent = "Login successful!";
                feedback.classList.remove('text-danger');
                feedback.classList.add('text-success');
                feedback.classList.remove('d-none');
    
                // Close modal and refresh
                setTimeout(() => {
                    document.querySelector("#login-modal .btn-close").click();
                    updateAuthState();
                }, 1000);
            } else {
                throw new Error(result.message || "Invalid login credentials.");
            }
        } catch (error) {
            feedback.textContent = error.message;
            feedback.classList.add('text-danger');
            feedback.classList.remove('d-none');
        }
    });
    

    // Handle logout
    document.getElementById("logout-btn").addEventListener("click", async () => {
        try {
            const result = await apiRequest("/login", "DELETE");
            if (result.success) {
                // Show a success message
                const toast = new bootstrap.Toast(document.getElementById("logout-success-toast"));
                toast.show();

                setTimeout(() => {
                window.location.href = "/"; 
                }, 2000);

                updateAuthState();
            } else {
                throw new Error(result.message || "Logout failed.");
            }
        } catch (error) {
            alert(error.message);
        }
    });

    // Handle search functionality
    document.getElementById("search-btn").addEventListener("click", async () => {
        const query = searchInput.value.trim();
        searchResults.innerHTML = ""; 
    
        if (!query) {
            alert("Please enter a search term.");
            return;
        }
    
        try {
            const result = await apiRequest(`/search?q=${query}`);
            if (result.success && result.users.length > 0) {
                result.users.forEach(user => {
                    const li = document.createElement("li");
                    li.className = "list-group-item list-group-item-dark";
                    li.innerHTML = `
                        <span>${user.username}</span>
                        <button class="follow-btn" data-username="${user.username}">
                            Follow
                        </button>
                    `;
                    searchResults.appendChild(li);
                });
    
                bindFollowEvents(); 
            } else {
                searchResults.innerHTML = "<li class='text-danger'>No users found.</li>";
            }
        } catch (error) {
            alert("Failed to fetch search results. Try again later.");
        }
    });
    
    
    // Bind Follow button click events
    function bindFollowEvents() {
        const followButtons = document.querySelectorAll(".follow-btn");
        followButtons.forEach(button => {
            button.addEventListener("click", async (e) => {
                const username = e.target.getAttribute("data-username");
                try {
                    const result = await apiRequest("/follow", "POST", { username });
                    if (result.success) {
                        alert(`You are now following ${username}!`);
                        e.target.disabled = true;
                        e.target.textContent = "Following";
                    } else {
                        alert(result.message || "Failed to follow the user.");
                    }
                } catch (error) {
                    alert("Error following user.");
                }
            });
        });
    }
    
    // Fetch and display the follow list with Unfollow button
    async function fetchFollowList() {
        followList.innerHTML = ""; 
        try {
            const result = await apiRequest("/following");
            if (result.success && result.following.length > 0) {
                result.following.forEach((follow) => {
                    const li = document.createElement("li");
                    li.className = "list-group-item list-group-item-dark d-flex justify-content-between align-items-center";
                    li.innerHTML = `
                        <span>${follow.username}</span>
                        <button class="unfollow-btn" data-username="${follow.username}">
                            Unfollow
                        </button>
                    `;
                    followList.appendChild(li);
                });
                bindUnfollowEvents(); 
            } else {
                followList.innerHTML = "<li class='text-light'>You are not following anyone yet.</li>";
            }
        } catch (error) {
            alert(error.message);
        }
    }
    

// Bind Unfollow button click events
function bindUnfollowEvents() {
    const unfollowButtons = document.querySelectorAll(".unfollow-btn");
    unfollowButtons.forEach(button => {
        button.addEventListener("click", async (e) => {
            const username = e.target.getAttribute("data-username");
            try {
                const result = await apiRequest("/follow", "DELETE", { username });
                if (result.success) {
                    alert(result.message);
                    fetchFollowList(); 
                } else {
                    alert(result.message || "Failed to unfollow the user.");
                }
            } catch (error) {
                alert(error.message);
            }
        });
    });
}


// Get DOM elements 
const postBtn = document.getElementById("post-btn"); 
const postSubmitBtn = document.getElementById("post-submit-btn"); 
const postContentInput = document.getElementById("post-content"); 
const postError = document.getElementById("post-error"); 
const contentsContainer = document.getElementById("contents-container"); 

// Function to fetch and display the feed content
async function fetchFeed() {
    try {
        const result = await apiRequest("/contents"); 
        if (result.success) {
            const loggedInUserId = (await apiRequest("/login")).userId; 
            
            // Map over the content 
            contentsContainer.innerHTML = result.contents
                .map(post => `
                <div class="post">
                    <p><strong>${post.username}</strong> ${
                        post.userId === loggedInUserId ? "<span class='badge bg-danger'>Your Post</span>" : ""
                    }</p>
                    <p>${post.content}</p>
                    ${post.image ? `<img src="${post.image}" alt="Post image" class="post-image"/>` : ""}
                    <small>Posted on ${new Date(post.createdAt).toLocaleString()}</small>
                    <div class="action-section">
                        <div class="like-comment-section">
                            <img 
                                src="${post.likes.includes(loggedInUserId) ? '/Icon-IMG/LikeFilled-IMG.png' : '/Icon-IMG/Like-IMG.png'}" 
                                alt="Like" 
                                class="like-img" 
                                data-post-id="${post._id}" 
                                data-liked="${post.likes.includes(loggedInUserId)}" />
                            <span class="like-count">${post.likeCount || 0} likes</span>
                            <img 
                                src="/Icon-IMG/Comment-IMG.png" 
                                alt="Comments" 
                                class="view-comments-img" 
                                data-post-id="${post._id}" />
                        </div>
                    </div>
                </div>
                `)
                .join(""); 
            
            bindLikeEvents();
            bindViewCommentsEvents(); 
        } else {
            contentsContainer.innerHTML = "<p>No content available.</p>"; 
        }
    } catch (error) {
        console.error("Failed to fetch feed:", error); 
    }
}

// Function to bind events for viewing comments
function bindViewCommentsEvents() {
    const viewCommentsImages = document.querySelectorAll(".view-comments-img");
    viewCommentsImages.forEach(image => {
        image.addEventListener("click", async (e) => {
            const postId = e.target.getAttribute("data-post-id"); 
            await openCommentsModal(postId); 
        });
    });
}

// Function to open the comments modal for a specific post
async function openCommentsModal(postId) {
    try {
        const result = await apiRequest(`/contents/${postId}`); 
        if (result.success) {
            const post = result.post; 
            
            // Populate the modal content with post details and comments
            const modalContent = document.getElementById("comments-modal-content");
            modalContent.innerHTML = `
                <h5>${post.username}</h5>
                <p>${post.content}</p>
                ${post.image ? `<img src="${post.image}" class="post-image" alt="Post image">` : ""}
                <small>Posted on ${new Date(post.createdAt).toLocaleString()}</small>
                <div class="comments">
                    <h5>Comments:</h5>
                    <ul>
                        ${post.comments.map(comment => `
                            <li class="d-flex align-items-start gap-2">
                                <img src="${comment.profilePicture}" alt="Avatar" class="comment-avatar" />
                                <div>
                                    <strong>${comment.username}</strong> ${comment.comment}<br />
                                    <small>${new Date(comment.createdAt).toLocaleString()}</small>
                                </div>
                            </li>
                        `).join('')} <!-- Join comments HTML -->
                    </ul>
                    <textarea class="comment-input" data-post-id="${post._id}" placeholder="Add a comment"></textarea>
                    <button class="btn btn-danger btn-sm add-comment-btn" data-post-id="${post._id}">Add Comment</button>
                </div>
            `;

            const commentsModal = new bootstrap.Modal(document.getElementById("comments-modal")); 
            commentsModal.show();

            bindCommentEvents(); 
        } else {
            alert("Failed to load comments."); 
        }
    } catch (error) {
        console.error("Error loading comments:", error); 
    }
}

// Function to bind events for adding comments
function bindCommentEvents() {
    const commentButtons = document.querySelectorAll(".add-comment-btn"); 
    commentButtons.forEach(button => {
        button.addEventListener("click", async (e) => {
            const postId = e.target.getAttribute("data-post-id"); 
            const commentInput = document.querySelector(`.comment-input[data-post-id="${postId}"]`); 
            const comment = commentInput.value.trim(); 
      
            if (!comment) {
                alert("Comment cannot be empty."); 
                return;
            }
      
            try {
                // Send a POST request to add a comment
                const result = await apiRequest(`/contents/${postId}/comments`, "POST", { comment });
                if (result.success) {
                    // Append the new comment to the existing comments list
                    const commentsList = e.target.closest(".comments").querySelector("ul");
                    commentsList.innerHTML += `
                        <li class="d-flex align-items-start gap-2">
                            <img src="${result.comment.profilePicture}" alt="Avatar" class="comment-avatar" />
                            <div>
                                <strong>${result.comment.username}</strong> ${result.comment.comment}<br />
                                <small>${new Date(result.comment.createdAt).toLocaleString()}</small>
                            </div>
                        </li>
                    `;
                    commentInput.value = ""; 
                } else {
                    throw new Error(result.message); 
                }
            } catch (error) {
                console.error("Failed to add comment:", error); 
                alert("Failed to add comment."); 
            }
        });
    });
}

// Function to bind events for liking posts
function bindLikeEvents() {
    const likeImages = document.querySelectorAll(".like-img"); 
    likeImages.forEach(image => {
        image.addEventListener("click", async (e) => {
            const postId = e.target.getAttribute("data-post-id");
            const isLiked = e.target.getAttribute("data-liked") === "true"; 

            try {
                // Send a POST request 
                const result = await apiRequest(`/contents/${postId}/like`, "POST");
                if (result.success) {           
                    e.target.src = result.liked ? '/Icon-IMG/LikeFilled-IMG.png' : '/Icon-IMG/Like-IMG.png';
                    e.target.setAttribute("data-liked", result.liked); 

                    // Update the like count displayed next to the button
                    const likeCountSpan = e.target.nextElementSibling;
                    let currentCount = parseInt(likeCountSpan.textContent.split(" ")[0], 10); 
                    currentCount = result.liked ? currentCount + 1 : currentCount - 1; 
                    likeCountSpan.textContent = `${currentCount} likes`; 
                } else {
                    throw new Error(result.message); 
                }
            } catch (error) {
                console.error("Failed to like post:", error); 
                alert("Failed to like post."); 
            }
        });
    });
}

    //Posting Content Event Listener
    postSubmitBtn.addEventListener("click", async () => {
        const content = postContentInput.value.trim();
        const imageFile = document.getElementById("post-image").files[0]; 
        postError.classList.add("d-none");
        postSubmitBtn.disabled = true; 
    
        if (!content && !imageFile) {
            postError.textContent = "Post content or image cannot be empty.";
            postError.classList.remove("d-none");
            postSubmitBtn.disabled = false; 
            return;
        }
    
        const formData = new FormData();
        formData.append("content", content);
        if (imageFile) formData.append("image", imageFile);
    
        try {
            const response = await fetch(`${apiBase}/contents`, {
                method: "POST",
                body: formData,
            });
    
            const result = await response.json();
            if (result.success) {
                postContentInput.value = "";
                document.getElementById("post-image").value = ""; 
                document.querySelector("#post-modal .btn-close").click();
                fetchFeed(); 
    
                // Show toast notification
                const toast = new bootstrap.Toast(document.getElementById("post-success-toast"));
                toast.show();
            } else {
                throw new Error(result.message);
            }
        } catch (error) {
            postError.textContent = error.message;
            postError.classList.remove("d-none");
        } finally {
            postSubmitBtn.disabled = false; 
        }
    });
    
      
    
    
// Notifications and Home button handling
document.getElementById("notifications-btn").addEventListener("click", () => {
    
    document.getElementById("contents-section").classList.add("d-none");
    document.getElementById("notifications-section").classList.remove("d-none");

   
    fetchNotifications();
});

document.getElementById("home-btn").addEventListener("click", () => {
    // Ensure the notifications section is hidden and the contents section is shown
    document.getElementById("notifications-section").classList.add("d-none");
    document.getElementById("contents-section").classList.remove("d-none");

    
    document.getElementById("contents-container").innerHTML = "";

    
    fetchFeed();
});

//Function to fetch notifications from (following) user posts    
async function fetchNotifications() {
    const notificationsContainer = document.getElementById("notifications-container");
    notificationsContainer.innerHTML = ""; 

    try {
        const result = await apiRequest("/notifications");
        if (result.success && result.notifications.length > 0) {
            result.notifications.forEach(notification => {
                const notificationElement = document.createElement("div");
                notificationElement.classList.add("notification-item");

                // Notification content
                const profilePicture = notification.profilePicture || "/images/default-profile.png";
                const profileImg = `<img src="${profilePicture}" alt="Profile Picture">`;
                const text = `<div class="notification-text">${notification.content}</div>`;
                const timestamp = `<div class="notification-timestamp">${new Date(notification.createdAt).toLocaleString()}</div>`;

                // Add to notification element
                notificationElement.innerHTML = profileImg + text + timestamp;
                notificationsContainer.appendChild(notificationElement);
            });
        } else {
            notificationsContainer.innerHTML = "<p class='text-light'>No new notifications.</p>";
        }
    } catch (error) {
        console.error("Failed to fetch notifications:", error);
        notificationsContainer.innerHTML = "<p class='text-danger'>Error fetching notifications.</p>";
    }
}

    // Search Content and Display Results in the Feed
// Persistent Search Results
document.getElementById("search-content-btn").addEventListener("click", async () => {
    const query = document.getElementById("search-content-input").value.trim();
    const contentsContainer = document.getElementById("contents-container");

    if (!query) {
        const toast = new bootstrap.Toast(document.getElementById("search-error-toast"));
        toast.show();
        return;
    }

    // Prevent clearing results unnecessarily
    contentsContainer.innerHTML = "<p>Loading...</p>"; // Show loading indicator

    try {
        // Fetch search results
        const response = await fetch(`/M00948372/users/search?q=${encodeURIComponent(query)}`);
        const result = await response.json();

        if (result.success) {
            // Clear previous results only when new data is available
            contentsContainer.innerHTML = "";

            if (result.users.length > 0) {
                // Populate search results
                result.users.forEach(user => {
                    user.contents.forEach(content => {
                        const postDiv = document.createElement("div");
                        postDiv.className = "post";
                        postDiv.innerHTML = `
                            <p><strong>${user.username}</strong></p>
                            <p>${content.content}</p>
                            ${content.image ? `<img src="${content.image}" alt="Post Image" class="post-image" />` : ""}
                            <small>Posted on ${new Date(content.createdAt).toLocaleString()}</small>
                        `;
                        contentsContainer.appendChild(postDiv);
                    });
                });
            } else {
                contentsContainer.innerHTML = `<p class="text-danger text-center">No users or posts found for "${query}".</p>`;
            }
        } else {
            contentsContainer.innerHTML = `<p class="text-danger text-center">${result.message}</p>`;
        }
    } catch (error) {
        console.error("Search Error:", error);
        contentsContainer.innerHTML = `<p class="text-danger text-center">An error occurred. Please try again.</p>`;
    }
});

    // Display user's content
    function displayUserContent(username, contents) {
        const contentsSection = document.getElementById("contents-section");
        contentsSection.innerHTML = `
            <h3 class="text-danger">Posts by ${username}</h3>
            ${contents.length > 0
                ? contents.map(content => `
                    <div class="post">
                        <p><strong>${username}</strong></p>
                        <p>${content.content}</p>
                        ${content.image ? `<img src="${content.image}" alt="Post image" class="post-image" />` : ""}
                        <small>Posted on ${new Date(content.createdAt).toLocaleString()}</small>
                    </div>
                  `).join("")
                : "<p>No posts found for this user.</p>"}
        `;
    }
    
    

// Function to fetch profile 
async function fetchProfile() {
    try {
        const result = await apiRequest("/profile"); 
        if (result.success) {
            // Update the follower count 
            document.getElementById("followers-count").textContent = result.followers;
            // Update the following count
            document.getElementById("following-count").textContent = result.following;
            // Update the profile picture 
            document.getElementById("profile-picture").src = result.profilePicture;
        }
    } catch (error) {
        console.error("Failed to fetch profile data:", error); 
    }
}

// Event listener for the "Upload Profile Picture" button
document.getElementById("upload-profile-picture-btn").addEventListener("click", async () => {
    const profilePictureInput = document.getElementById("profile-picture-input"); 
    if (!profilePictureInput.files[0]) {
        alert("Please select a file."); 
        return;
    }

    const formData = new FormData(); 
    formData.append("profilePicture", profilePictureInput.files[0]); 

    try {
       
        const response = await fetch(`${apiBase}/profile/picture`, {
            method: "POST", 
            body: formData, 
        });

        const result = await response.json(); 
        if (result.success) {
            alert("Profile picture updated successfully!"); 
            
            document.getElementById("profile-picture").src = result.profilePicture;
        } else {
            throw new Error(result.message); 
        }
    } catch (error) {
        alert("Failed to upload profile picture."); 
        console.error(error); 
    }
});


      // Anime Search Functionality
document.getElementById("search-content-btn").addEventListener("click", async () => {
    const query = document.getElementById("search-content-input").value.trim();
    const contentsContainer = document.getElementById("contents-container");
  

    contentsContainer.innerHTML = "<p>Loading...</p>"; 
  
    try {
      const result = await apiRequest(`/anime?query=${query}`);
      if (result.success) {
        // Display anime results
        contentsContainer.innerHTML = `
          <h5>Anime Results:</h5>
          ${result.anime
            .map(
              anime => `
              <div class="post">
                <h6>${anime.title}</h6>
                <img src="${anime.imageUrl}" alt="${anime.title}" class="post-image" />
                <p>${anime.synopsis || "No synopsis available."}</p>
                <p><strong>Episodes:</strong> ${anime.episodes || "Unknown"}</p>
                <p><strong>Score:</strong> ${anime.score || "N/A"}</p>
              </div>
            `
            )
            .join("")}
        `;
      } else {
        contentsContainer.innerHTML = "<p class='text-danger'>No anime found.</p>";
      }
    } catch (error) {
      console.error("Error fetching anime data:", error);
      contentsContainer.innerHTML = "<p class='text-danger'>Failed to fetch anime data.</p>";
    }
  });
  
      
    
    // Update UI for authentication
    async function updateAuthState() {
        try {
            const result = await apiRequest("/login");
            if (result.loggedIn) {
                document.getElementById("login-btn").classList.add("d-none");
                document.getElementById("register-btn").classList.add("d-none");
                document.getElementById("logout-btn").classList.remove("d-none");
                document.getElementById("post-btn").classList.remove("d-none");
                fetchFeed();
                fetchFollowList();
                fetchProfile();
            } else {
                document.getElementById("login-btn").classList.remove("d-none");
                document.getElementById("register-btn").classList.remove("d-none");
                document.getElementById("logout-btn").classList.add("d-none");
                document.getElementById("post-btn").classList.add("d-none");
                contentsContainer.innerHTML = "<p>Please log in to see posts.</p>";
                followList.innerHTML = ""; // Clear follow list on logout
            }
        } catch (error) {
            alert(error.message);
        }
    }


    updateAuthState();
});
