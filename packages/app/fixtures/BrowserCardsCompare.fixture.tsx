import BrowserHandoffDemo from './BrowserHandoffDemo.fixture';

// The bot's browser cards as develop's ChatMessage draws them and as the
// native message list hosts them, to compare.
export default {
  react: <BrowserHandoffDemo />,
  native: <BrowserHandoffDemo native />,
};
