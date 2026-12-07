pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  triggers {
    pollSCM('H/2 * * * *')
  }

  environment {
    IMAGE     = 'kanishka2000/taskflow-api'
    NAMESPACE = 'taskflow'
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
        script {
          env.TAG = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
        }
        echo "Deploying commit ${env.TAG}"
      }
    }

    stage('Wait for CI image') {
      steps {
        timeout(time: 15, unit: 'MINUTES') {
          waitUntil(initialRecurrencePeriod: 15000) {
            script {
              sh(script: "curl -sf https://hub.docker.com/v2/repositories/${IMAGE}/tags/${TAG} > /dev/null", returnStatus: true) == 0
            }
          }
        }
      }
    }

    stage('Deploy to Kubernetes') {
      steps {
        withCredentials([file(credentialsId: 'kubeconfig-kind', variable: 'KUBECONFIG')]) {
          sh '''
            sed -i "s#image: .*/taskflow-api:.*#image: ${IMAGE}:${TAG}#" k8s/base/api.yaml
            kubectl apply -k k8s/base
            kubectl -n ${NAMESPACE} annotate deployment/taskflow-api kubernetes.io/change-cause="Jenkins #${BUILD_NUMBER} commit ${TAG}" --overwrite
            kubectl -n ${NAMESPACE} rollout status deployment/taskflow-api --timeout=180s
          '''
        }
      }
    }

    stage('Smoke test') {
      steps {
        withCredentials([file(credentialsId: 'kubeconfig-kind', variable: 'KUBECONFIG')]) {
          sh 'kubectl -n ${NAMESPACE} run smoke-${BUILD_NUMBER} --rm -i --restart=Never --image=curlimages/curl -- curl -sf http://taskflow-api/api/info'
        }
      }
    }
  }

  post {
    success {
      echo "Deployed ${IMAGE}:${TAG}"
    }
    failure {
      withCredentials([file(credentialsId: 'kubeconfig-kind', variable: 'KUBECONFIG')]) {
        sh 'kubectl -n ${NAMESPACE} rollout undo deployment/taskflow-api || true'
      }
    }
    always {
      cleanWs()
    }
  }
}
