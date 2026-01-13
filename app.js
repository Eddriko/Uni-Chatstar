/*
=== HS-RM Chat App - Haupt-Logik ===
Funktionen implementiert:
1. Passwort Reset
2. Eigene Nachrichten in blauer Farbe
3. Delete-Button nur bei eigenen Nachrichten
4. Effizientes Laden (50 Nachrichten, Infinite Scroll)
5. Debounced Reload
6. Firebase Authentication mit @hs-rm.de Restriktion

Autor: [Adrian Wanyama]
Datum: [13.01.2026]
*/

// Globale Variablen
let currentUser = null;
let lastMessageTimestamp = null;
let isLoading = false;
let messageBatchSize = 50;

// DOM Elemente
const authSection = document.getElementById('auth-section');
const chatSection = document.getElementById('chat-section');
const authError = document.getElementById('auth-error');
const messagesContainer = document.getElementById('messages');
const messagesLoading = document.getElementById('messages-loading');
const loadMoreBtn = document.getElementById('load-more');

// Firebase Listener
auth.onAuthStateChanged((user) => {
    if (user && user.email.endsWith('@hs-rm.de')) {
        currentUser = user;
        showChat();
        loadMessages();
        setupScrollListener();
    } else {
        currentUser = null;
        showAuth();
    }
});

// Authentifizierung
async function register() {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    if (!email.endsWith('@hs-rm.de')) {
        showError('❌ Nur @hs-rm.de Emails sind erlaubt!');
        return;
    }
    
    try {
        await auth.createUserWithEmailAndPassword(email, password);
        showError('✅ Registrierung erfolgreich!');
    } catch (error) {
        showError('Fehler: ' + error.message);
    }
}

async function login() {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    try {
        await auth.signInWithEmailAndPassword(email, password);
    } catch (error) {
        showError('Login fehlgeschlagen: ' + error.message);
    }
}

async function resetPassword() {
    const email = document.getElementById('email').value;
    
    if (!email) {
        showError('Bitte Email eingeben');
        return;
    }
    
    try {
        await auth.sendPasswordResetEmail(email);
        showError('✅ Passwort-Reset Email wurde gesendet!');
    } catch (error) {
        showError('Fehler: ' + error.message);
    }
}

function logout() {
    auth.signOut();
}

// Chat Funktionen
async function loadMessages(loadMore = false) {
    if (isLoading) return;
    isLoading = true;
    
    try {
        let query = database.ref('messages')
            .orderByChild('timestamp')
            .limitToLast(messageBatchSize);
        
        if (loadMore && lastMessageTimestamp) {
            query = query.endAt(lastMessageTimestamp - 1);
        }
        
        const snapshot = await query.once('value');
        const messages = [];
        
        snapshot.forEach((childSnapshot) => {
            const message = childSnapshot.val();
            message.id = childSnapshot.key;
            messages.push(message);
            
            if (!lastMessageTimestamp || message.timestamp < lastMessageTimestamp) {
                lastMessageTimestamp = message.timestamp;
            }
        });
        
        displayMessages(messages.reverse(), loadMore);
        messagesLoading.style.display = 'none';
        
        if (messages.length === messageBatchSize) {
            loadMoreBtn.style.display = 'block';
        }
    } catch (error) {
        console.error('Fehler beim Laden:', error);
        showError('Nachrichten konnten nicht geladen werden');
    }
    
    isLoading = false;
}

function loadMoreMessages() {
    loadMessages(true);
}

function displayMessages(messages, append = false) {
    if (!append) {
        messagesContainer.innerHTML = '';
    }
    
    messages.forEach(message => {
        const isOwn = currentUser && message.uid === currentUser.uid;
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${isOwn ? 'own-message' : 'other-message'}`;
        messageDiv.id = `msg-${message.id}`;
        
        let html = `
            <div style="display: flex; justify-content: space-between; align-items: start;">
                <div>
                    <strong>${message.uid.substring(0, 8)}</strong>
                    <p style="margin: 5px 0;">${message.text}</p>
                    <small>${formatTime(message.timestamp)}</small>
                </div>
        `;
        
        if (isOwn) {
            html += `<button class="delete-btn" onclick="deleteMessage('${message.id}')" title="Nachricht löschen">×</button>`;
        }
        
        html += `</div>`;
        messageDiv.innerHTML = html;
        
        if (append) {
            messagesContainer.prepend(messageDiv);
        } else {
            messagesContainer.appendChild(messageDiv);
        }
    });
    
    if (!append) {
        scrollToBottom();
    }
}

async function sendMessage() {
    const input = document.getElementById('message-input');
    const text = input.value.trim();
    
    if (!text || !currentUser) return;
    
    try {
        const message = {
            text: text,
            uid: currentUser.uid,
            timestamp: Date.now(),
            email: currentUser.email
        };
        
        await database.ref('messages').push(message);
        input.value = '';
        
        // Debounced reload
        setTimeout(() => loadMessages(), 500);
    } catch (error) {
        console.error('Fehler:', error);
        showError('Nachricht konnte nicht gesendet werden');
    }
}

async function deleteMessage(messageId) {
    if (!confirm('Nachricht wirklich löschen?')) return;
    
    try {
        await database.ref(`messages/${messageId}`).remove();
        document.getElementById(`msg-${messageId}`)?.remove();
    } catch (error) {
        showError('Löschen fehlgeschlagen: ' + error.message);
    }
}

// Hilfsfunktionen
function showAuth() {
    authSection.style.display = 'block';
    chatSection.style.display = 'none';
    authError.style.display = 'none';
}

function showChat() {
    authSection.style.display = 'none';
    chatSection.style.display = 'block';
}

function showError(message) {
    authError.textContent = message;
    authError.style.display = 'block';
    setTimeout(() => authError.style.display = 'none', 5000);
}

function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit'
    });
}

function handleKeyPress(event) {
    if (event.key === 'Enter') {
        sendMessage();
    }
}

function setupScrollListener() {
    const container = document.querySelector('.messages-container');
    container.addEventListener('scroll', () => {
        if (container.scrollTop === 0 && !isLoading) {
            loadMoreMessages();
        }
    });
}

function scrollToBottom() {
    const container = document.querySelector('.messages-container');
    container.scrollTop = container.scrollHeight;
}

// Initialisierung
document.addEventListener('DOMContentLoaded', () => {
    console.log('Chat App geladen');
});