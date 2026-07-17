interface ToastData {
    message: string;
    type: 'primary' | 'success' | 'error' | 'warning';
}

class Toast {
    
    static show(data: ToastData) {
        const toastElement = document.createElement('div');
        toastElement.classList.add('toast');
        toastElement.classList.add(data.type);
        
        // 创建 toast 内容结构
        toastElement.innerHTML = `
            <div class="toast-content">
                <span class="toast-message">${data.message}</span>
            </div>
        `;
        
        document.body.appendChild(toastElement);

        // 触发入场动画
        setTimeout(() => {
            toastElement.classList.add('toast-show');
        }, 10);

        // 自动移除
        setTimeout(() => {
            toastElement.classList.remove('toast-show');
            toastElement.classList.add('toast-hide');
            setTimeout(() => {
                toastElement.remove();
            }, 300);
        }, 2000);
    }
}

export default Toast;