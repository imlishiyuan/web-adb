interface ConfirmOptions {
  message: string
  confirmText?: string
  cancelText?: string
}

class Confirm {
  static show(options: ConfirmOptions): Promise<boolean> {
    const { message, confirmText = '确认', cancelText = '取消' } = options

    return new Promise((resolve) => {
      const overlay = document.createElement('div')
      overlay.className = 'confirm-overlay'
      overlay.innerHTML = `
        <div class="confirm-backdrop"></div>
        <div class="confirm-wrapper">
          <div class="confirm-dialog modal-glass dark:modal-glass-dark">
            <div class="confirm-body">
              <i class="fas fa-exclamation-triangle text-[1.3rem] text-error mb-3 block text-center"></i>
              <p class="confirm-message">${message}</p>
              <div class="confirm-actions">
                <button class="confirm-btn-cancel">${cancelText}</button>
                <button class="confirm-btn-danger">${confirmText}</button>
              </div>
            </div>
          </div>
        </div>
      `
      document.body.appendChild(overlay)

      const cancelBtn = overlay.querySelector('.confirm-btn-cancel')!
      const confirmBtn = overlay.querySelector('.confirm-btn-danger')!
      const backdrop = overlay.querySelector('.confirm-backdrop')!

      const cleanup = (result: boolean) => {
        overlay.classList.add('confirm-closing')
        setTimeout(() => overlay.remove(), 200)
        resolve(result)
      }

      cancelBtn.addEventListener('click', () => cleanup(false))
      backdrop.addEventListener('click', () => cleanup(false))
      confirmBtn.addEventListener('click', () => cleanup(true))

      requestAnimationFrame(() => overlay.classList.add('confirm-open'))
    })
  }
}

export default Confirm
