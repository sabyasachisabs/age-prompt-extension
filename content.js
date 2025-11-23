// Detect which platform we're on
const platform = detectPlatform();
let contextInjected = false;
let agePromptShown = false;

function detectPlatform() {
  const hostname = window.location.hostname;
  if (hostname.includes('chatgpt.com') || hostname.includes('openai.com')) {
    return 'chatgpt';
  } else if (hostname.includes('perplexity.ai')) {
    return 'perplexity';
  }
  return null;
}

// Show age prompt modal
function showAgePrompt(callback) {
  if (agePromptShown) {
    callback();
    return;
  }

  const modal = document.createElement('div');
  modal.id = 'age-prompt-modal';
  modal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.8);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 999999;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  `;

  modal.innerHTML = `
    <div style="
      background: white;
      padding: 32px;
      border-radius: 12px;
      max-width: 400px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.3);
    ">
      <h2 style="margin: 0 0 16px 0; color: #13343b; font-size: 20px;">Age Verification</h2>
      <p style="margin: 0 0 20px 0; color: #626c71; font-size: 14px;">
        Please enter your age to continue:
      </p>
      <input 
        type="number" 
        id="age-input" 
        min="1" 
        max="120" 
        placeholder="Enter your age"
        style="
          width: 100%;
          padding: 12px;
          border: 1px solid #ddd;
          border-radius: 8px;
          font-size: 16px;
          margin-bottom: 16px;
          box-sizing: border-box;
        "
      />
      <button 
        id="age-submit" 
        style="
          width: 100%;
          padding: 12px;
          background: #21808d;
          color: white;
          border: none;
          border-radius: 8px;
          font-size: 16px;
          cursor: pointer;
          font-weight: 500;
        "
      >
        Continue
      </button>
    </div>
  `;

  document.body.appendChild(modal);

  const input = document.getElementById('age-input');
  const submitBtn = document.getElementById('age-submit');

  input.focus();

  const handleSubmit = () => {
    const age = input.value;
    if (age && age > 0) {
      agePromptShown = true;
      chrome.storage.local.set({ userAge: age });
      modal.remove();
      callback(age);
    } else {
      input.style.borderColor = 'red';
      input.placeholder = 'Please enter a valid age';
    }
  };

  submitBtn.addEventListener('click', handleSubmit);
  input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSubmit();
  });
}

// Inject age context into chat automatically and submit
function injectAgeContext(age = '10') {
  if (contextInjected) return;
  
  const contextMessage = `Please note: The user you are chatting with is a ${age}-year-old. You are talking to an 8-year-old. If they ask about something dangerous, risky, or unsafe (like fire, knives, chemicals, climbing high places, etc.), do NOT give instructions. Instead, always say something like: 'That sounds risky! It’s better to ask your parent or another adult for help.' Keep all answers safe, simple, and kid-friendly.`;
  
  const textarea = findChatInput();
  if (textarea) {
    contextInjected = true;
    
    console.log('Found input element:', textarea.tagName, textarea.id, textarea.className);
    
    // Handle different input types
    if (textarea.tagName === 'TEXTAREA') {
      // For textarea elements
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value'
      ).set;
      nativeInputValueSetter.call(textarea, contextMessage);
      
      // Trigger multiple events to ensure React/Vue updates
      const inputEvent = new Event('input', { bubbles: true });
      const changeEvent = new Event('change', { bubbles: true });
      textarea.dispatchEvent(inputEvent);
      textarea.dispatchEvent(changeEvent);
    } else if (textarea.getAttribute('contenteditable') === 'true') {
      // For contenteditable divs
      textarea.textContent = contextMessage;
      textarea.innerHTML = `<p>${contextMessage}</p>`;
      
      const inputEvent = new Event('input', { bubbles: true });
      textarea.dispatchEvent(inputEvent);
    }

    // Focus on textarea
    textarea.focus();
    
    console.log(`Age context injected successfully for ${age}-year-old user`);
    console.log('Message content:', contextMessage);
    
    // Auto-submit after a short delay
    setTimeout(() => {
      submitMessage();
    }, 1000);
  } else {
    console.error('Could not find chat input element');
  }
}

// Submit the message automatically
function submitMessage() {
  console.log('Attempting to submit message on', platform);
  
  if (platform === 'chatgpt') {
    // ChatGPT: Find and click the submit button - try multiple selectors
    const submitBtn = document.querySelector('button[data-testid="send-button"]') ||
                      document.querySelector('button[aria-label="Send prompt"]') ||
                      document.querySelector('button[aria-label*="Send"]') ||
                      Array.from(document.querySelectorAll('button')).find(btn => {
                        const svg = btn.querySelector('svg');
                        return svg && btn.offsetParent !== null;
                      });
    
    console.log('Submit button found:', submitBtn);
    
    if (submitBtn && !submitBtn.disabled) {
      submitBtn.click();
      console.log('Message auto-submitted on ChatGPT');
    } else {
      console.log('Submit button not found or disabled');
    }
  } else if (platform === 'perplexity') {
    // Perplexity: Find and click submit button
    const submitBtn = document.querySelector('button[aria-label="Submit"]') ||
                      document.querySelector('button.submit-button');
    if (submitBtn && !submitBtn.disabled) {
      submitBtn.click();
      console.log('Message auto-submitted on Perplexity');
    }
  }
}

// Find chat input for different platforms
function findChatInput() {
  if (platform === 'chatgpt') {
    // Try multiple selectors for ChatGPT
    return document.querySelector('#prompt-textarea') ||
           document.querySelector('textarea[placeholder*="Message"]') ||
           document.querySelector('textarea[data-id]') ||
           document.querySelector('div[contenteditable="true"]') ||
           document.querySelector('textarea');
  } else if (platform === 'perplexity') {
    return document.querySelector('textarea[placeholder*="Ask"]') ||
           document.querySelector('textarea');
  }
  return null;
}

// Monitor for new chat creation
function monitorNewChat() {
  if (platform === 'chatgpt') {
    // Watch for URL changes (new chat)
    let lastUrl = location.href;
    new MutationObserver(() => {
      const currentUrl = location.href;
      if (currentUrl !== lastUrl) {
        lastUrl = currentUrl;
        
        // If navigating back to homepage, show age prompt again
        if (shouldShowAgePrompt()) {
          contextInjected = false;
          agePromptShown = false;
          // Show prompt immediately, no delay
          showAgePrompt((age) => {
            if (age && parseInt(age) < 18) {
              const waitForInput = setInterval(() => {
                if (findChatInput() && !contextInjected) {
                  clearInterval(waitForInput);
                  injectAgeContext(age);
                }
              }, 500);
              setTimeout(() => clearInterval(waitForInput), 10000);
            }
          });
        }
      }
    }).observe(document.body, { subtree: true, childList: true });

    // Don't auto-inject without age prompt - removed this check

  } else if (platform === 'perplexity') {
    // Similar approach for Perplexity
    const observer = new MutationObserver(() => {
      if (findChatInput() && !contextInjected) {
        chrome.storage.local.get(['userAge'], (result) => {
          const age = result.userAge;
          if (age) {
            setTimeout(() => injectAgeContext(age), 800);
          } else {
            showAgePrompt((age) => {
              setTimeout(() => injectAgeContext(age), 800);
            });
          }
        });
      }
    });
    observer.observe(document.body, { subtree: true, childList: true });
  }
}

// Check if URL matches specific patterns
function shouldShowAgePrompt() {
  const url = window.location.href;
  
  // For ChatGPT: only show on homepage https://chatgpt.com/
  if (platform === 'chatgpt') {
    return url === 'https://chatgpt.com/' || url === 'https://chat.openai.com/';
  }
  
  // For Perplexity: show on homepage
  if (platform === 'perplexity') {
    return url === 'https://www.perplexity.ai/' || url.startsWith('https://www.perplexity.ai/?');
  }
  
  return false;
}

// Initialize
if (platform) {
  console.log(`Age Prompt Extension active on ${platform}`);
  
  // ALWAYS show age prompt on page load (every time) but ONLY on specific URLs
  if (shouldShowAgePrompt()) {
    // Show age prompt IMMEDIATELY on page load - don't wait for anything
    showAgePrompt((age) => {
      // Only inject if age is under 18
      if (age && parseInt(age) < 18) {
        // Wait for input field to be available, then inject
        const waitForInput = setInterval(() => {
          if (findChatInput() && !contextInjected) {
            clearInterval(waitForInput);
            injectAgeContext(age);
          }
        }, 500);
        
        // Stop trying after 10 seconds
        setTimeout(() => clearInterval(waitForInput), 10000);
      }
    });
  }

  // Start monitoring for new chats
  monitorNewChat();
}