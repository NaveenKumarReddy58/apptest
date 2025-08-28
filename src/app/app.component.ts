import { Component, EnvironmentInjector, NgZone, OnInit } from '@angular/core';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { Capacitor } from '@capacitor/core';
import { Keyboard, KeyboardResize } from '@capacitor/keyboard';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Platform } from '@ionic/angular';
import { map } from 'rxjs';
interface ChatMessage {
  id?: string;
  text: string;
  timestamp: any;
  username: string;
}

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})

export class AppComponent implements OnInit {
  messages: ChatMessage[] = [];
  newMsg: string = '';
  username: string = '';
  loading: boolean = true;
  isValidToken: boolean = false;
  isIOS: boolean = false;
  isAndroid: boolean = false;
  isWeb: boolean = false;

  constructor(
    private firestore: AngularFirestore,
    private injector: EnvironmentInjector,
    private ngZone: NgZone,
    private platform: Platform
  ) {
    this.initializeApp();
  }

  ngOnInit() {
    const token = prompt('Testing Prompt 1') || '';
    this.injector.runInContext(() => {
      this.firestore.collection('token').valueChanges().subscribe({
        next: (data: any) => {
          console.log(data[0].token)
          if (data[0].token === token) {
            this.isValidToken = true;
            this.getData();
          }
        },
        error: err => console.error('❌ Firestore connection failed:', err)
      })
    })

    setInterval(() => {
      this.deleteOldMessages();
    }, 10000);
  }
  getData() {
    if (!this.isValidToken) return;
    this.username = prompt('Testing Prompt 2') || 'Guest';

    this.injector.runInContext(() => {
      this.firestore
        .collection<ChatMessage>('messages', ref => ref.orderBy('timestamp'))
        .snapshotChanges()
        .pipe(
          map(actions =>
            actions.map(a => {
              const data = a.payload.doc.data() as ChatMessage;
              const id = a.payload.doc.id;
              return { id, ...data };
            })
          )
        )
        .subscribe(msgs => {
          this.ngZone.run(() => {
            this.messages = msgs;
            this.loading = false;
          });
        });
    });
  }

  sendData() {
    if (!this.isValidToken) return;
    const text = this.newMsg.trim();
    if (!text) return;

    const msg: ChatMessage = {
      text,
      username: this.username,
      timestamp: new Date()
    };

    this.injector.runInContext(() => {
      this.firestore.collection('messages').add(msg)
        .then(() => this.newMsg = '');
    });
  }

  isMyMessage(msg: ChatMessage) {
    return msg.username === this.username;
  }

  deleteAllMessages() {
    this.injector.runInContext(() => {
      this.firestore.collection('messages').get().subscribe(snapshot => {
        if (snapshot.empty) return;

        const batch = this.firestore.firestore.batch();
        snapshot.forEach(doc => {
          const ref = this.firestore.firestore.collection('messages').doc(doc.id);
          batch.delete(ref);
        });

        batch.commit()
          .then(() => console.log('✅ All messages deleted'))
          .catch(err => console.error('❌ Deletion failed:', err));
      });
    });
  }

  getFormattedTime(timestamp: any): string {
    let date: Date;

    if (timestamp?.toDate) {
      date = timestamp.toDate(); // Firestore Timestamp
    } else if (timestamp?.seconds) {
      date = new Date(timestamp.seconds * 1000); // Raw object
    } else {
      return '';
    }

    // Format options for date and time
    const options: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: 'short',    // Aug
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true       // 12-hour format with AM/PM
    };

    return date.toLocaleString(undefined, options);
  }

  deleteOldMessages() {
    console.log("testing")
    const twoMinutesAgo = new Date(Date.now() - 1 * 60 * 1000); // 2 minutes ago

    this.injector.runInContext(() => {
      this.firestore.collection('messages', ref =>
        ref.where('timestamp', '<', twoMinutesAgo).orderBy('timestamp', 'desc')
      ).get()
        .subscribe(snapshot => {
          const docs = snapshot.docs;
          console.log(docs);
          const batch = this.firestore.firestore.batch();

          // Skip the first (latest) message, delete the rest
          for (let i = 1; i < docs.length; i++) {
            console.log(docs.length);
            if(docs.length <= 1) {
              return;
            } else {
            const ref = this.firestore.firestore.collection('messages').doc(docs[i].id);
            batch.delete(ref);
            }
           
          }

          batch.commit()
            .then(() => console.log(`✅ Deleted ${docs.length - 1} old message(s), preserved the latest.`))
            .catch(err => console.error('❌ Error deleting messages:', err));
        });
    });
  }

  initializeApp() {
    this.platform.ready().then(() => {
      this.isIOS = this.platform.is('ios');
      this.isAndroid = this.platform.is('android');
      this.isWeb = Capacitor.getPlatform() === 'web';

      if (!this.isWeb) Keyboard.setResizeMode({ mode: KeyboardResize.None });

      this.setStatusBarStyle();
    });
  }

  async setStatusBarStyle() {
    if (this.isIOS || this.isAndroid) {
      StatusBar.setOverlaysWebView({ overlay: false });
      StatusBar.setBackgroundColor({ color: '#ffffff' });

      if (this.isIOS) {
        StatusBar.setStyle({ style: Style.Dark });
      } else if (this.isAndroid) {
        StatusBar.setStyle({ style: Style.Light });
      }
    }
  }

}
