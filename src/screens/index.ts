// Lazy-loadable screen exports
export { default as HomeScreen }      from './HomeScreen'
export { PortfolioScreen }            from './OtherScreens'
export { default as SwapScreen }      from './SwapScreen'
export { default as OffRampScreen }   from './OffRampScreen'
export { ProfileScreen }              from './OtherScreens'
export { SendScreen as default }      from './OtherScreens'
export { ReceiveScreen }              from './OtherScreens'

// Re-export ReceiveScreen as default for lazy import in App.tsx
export { ReceiveScreen as default2 }  from './OtherScreens'
